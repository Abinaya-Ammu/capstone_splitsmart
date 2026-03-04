import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { groupAPI, expenseAPI, aiAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';

// ── Tesseract OCR loader ─────────────────────────────────────────────────────
function loadTesseract() {
  return new Promise(resolve => {
    if (window.Tesseract) { resolve(window.Tesseract); return; }
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
    s.onload = () => resolve(window.Tesseract);
    document.head.appendChild(s);
  });
}

// ── Smart receipt parser ─────────────────────────────────────────────────────
function parseReceiptText(text) {
  const rawLines = text.split('\n').map(l => l.trim()).filter(Boolean);

  // Merge continuation lines: "CGST 2.5% ₹\n41.5" → "CGST 2.5% ₹ 41.5"
  const lines = [];
  for (let i = 0; i < rawLines.length; i++) {
    const curr = rawLines[i];
    const prev = lines[lines.length - 1];
    if (prev && /^[\d,. ]+$/.test(curr) && curr.replace(/[\s,.]/g,'').length <= 6) {
      const lp = prev.toLowerCase();
      if (lp.includes('cgst')||lp.includes('sgst')||lp.includes('igst')||
          lp.includes('gst')||lp.includes('tax')||lp.includes('total')||
          lp.includes('subtotal')||lp.includes('service')) {
        lines[lines.length - 1] = prev + ' ' + curr; continue;
      }
    }
    lines.push(curr);
  }

  const items = [];
  let grandTotal = 0, taxTotal = 0, subTotal = 0;

  // Lines to skip (junk: address, invoice, footer, etc.)
  const isJunk = line => {
    const l = line.toLowerCase();
    return l.includes('nagar')||l.includes('rajasthan')||l.includes('maharashtra')||
           l.includes('gujarat')||l.includes('karnataka')||l.includes('tamil')||
           l.includes('invoice no')||l.includes('invoice:')||
           l.includes('table')||l.includes('toll-free')||l.includes('toll free')||
           l.includes('call us')||l.includes('save paper')||l.includes('nature')||
           l.includes('queries')||l.includes('complaint')||l.includes('feedback')||
           l.includes('name:')||l.includes('date:')||l.includes('time:')||
           l.includes('mode:')||l.includes('receipt')||l.includes('thank you')||
           l.includes('visit again')||l.includes('www.')||l.includes('http')||
           l.includes('gstin')||l.includes('fssai')||l.includes('pin:')||
           /^\d{4,}$/.test(line.trim())||  // bare long numbers (pin, phone)
           line.length < 3;
  };

  lines.forEach(line => {
    if (isJunk(line)) return;
    const lower = line.toLowerCase();

    // Extract all numbers from line
    const nums = [...line.matchAll(/(\d{1,6}(?:[.,]\d{1,2})?)/g)]
      .map(m => parseFloat(m[1].replace(',', '')))
      .filter(n => !isNaN(n) && n > 0 && n < 100000);
    if (!nums.length) return;
    const lastAmt = nums[nums.length - 1]; // rightmost = line total

    // ── Grand total (highest priority) ──
    if ((lower.includes('total') && !lower.includes('sub') &&
         !lower.includes('cgst') && !lower.includes('sgst') && !lower.includes('tax')) ||
        lower.includes('grand total') || lower.includes('net amount') ||
        lower.includes('amount due') || lower.includes('net payable') ||
        lower.includes('bill amount')) {
      grandTotal = Math.max(grandTotal, lastAmt); return;
    }

    // ── Sub total ──
    if (lower.includes('subtotal')||lower.includes('sub-total')||lower.includes('sub total')) {
      subTotal = Math.max(subTotal, lastAmt); return;
    }

    // ── Tax lines: CGST/SGST/GST etc ──
    // Filter: the ₹ amount is the LARGEST non-percentage number in the line
    if (lower.includes('cgst')||lower.includes('sgst')||lower.includes('igst')||
        lower.includes('gst')||lower.includes('service tax')||
        lower.includes('service charge')||lower.includes('vat')) {
      // Exclude numbers that look like percentages (< 20 and followed by %)
      const taxAmt = nums
        .filter(n => n >= 1 && n < 5000)
        .filter(n => {
          // skip if it's a percentage like "2.5"
          const idx = line.indexOf(String(n));
          const after = line.slice(idx + String(n).length).trim();
          return !after.startsWith('%');
        })
        .slice(-1)[0] || 0; // take rightmost qualifying number
      if (taxAmt > 0) {
        taxTotal += taxAmt;
        const label = lower.includes('cgst') ? 'CGST' :
                      lower.includes('sgst') ? 'SGST' :
                      lower.includes('igst') ? 'IGST' : 'GST/Tax';
        items.push({ name: label, amount: Math.round(taxAmt * 100) / 100, isTax: true });
      }
      return;
    }

    // ── Skip discounts ──
    if (lower.includes('discount')||lower.includes('offer')||lower.includes('saving')||
        lower.includes('promo')||lower.includes('coupon')) return;

    // ── Regular food/item line ──
    // Remove amounts, qty patterns, symbols to get clean name
    const cleanName = line
      .replace(/[₹]/g, '')
      .replace(/\b\d+\s*[xX×]\s*\d+/g, '')   // "2 x 350"
      .replace(/\s+[xX×]\s+\d+/g, '')          // "× 2"
      .replace(/\d+\s*[xX×]\s*/g, '')           // "2 ×"
      .replace(/[\d.,]+/g, '')
      .replace(/[^a-zA-Z\s]/g, ' ')
      .replace(/\s+/g, ' ').trim();

    if (cleanName.length >= 2) {
      items.push({ name: cleanName, amount: lastAmt, isTax: false });
    }
  });

  // Best total: grandTotal > subTotal+tax > items+tax
  let total = grandTotal > 0 ? grandTotal :
    subTotal > 0 ? Math.round((subTotal + taxTotal) * 100) / 100 :
    Math.round((items.filter(i => !i.isTax).reduce((s, i) => s + i.amount, 0) + taxTotal) * 100) / 100;

  // Fallback: take largest 3+ digit number
  if (total === 0) {
    const ns = [...text.matchAll(/(\d{3,6}(?:\.\d{1,2})?)/g)]
      .map(m => parseFloat(m[1])).filter(n => n > 50 && n < 100000);
    if (ns.length) total = Math.max(...ns);
  }

  return { items, total, taxTotal: Math.round(taxTotal * 100) / 100 };
}

// ── Voice command parser ─────────────────────────────────────────────────────
function parseVoiceCommand(t) {
  const lower = t.toLowerCase();
  const addRe = /add (?:expense|bill|payment)?(?:\s+of)?\s+(?:rs\.?|₹)?(\d+(?:\.\d{1,2})?)\s+(?:for|on)?\s+(.+?)(?:\s+in\s+(.+))?$/i;
  const m = lower.match(addRe);
  if (m) return { action:'add_expense', amount:parseFloat(m[1]), description:m[2]?.trim()||'Expense', group:m[3]?.trim()||'' };
  if (lower.includes('show groups')||lower.includes('open groups')) return { action:'navigate', page:'/groups' };
  if (lower.includes('settlement')||lower.includes('balance')) return { action:'balance_query' };
  return { action:'unknown' };
}

// ── Constants ────────────────────────────────────────────────────────────────
const CAT_EMOJI = { GENERAL:'◎',FOOD:'🍽️',TRANSPORT:'🚗',ENTERTAINMENT:'🎮',SHOPPING:'🛍️',UTILITIES:'💡',MEDICAL:'🏥',TRAVEL:'✈️',RENT:'🏠',OTHER:'📦' };
const CATEGORIES = ['GENERAL','FOOD','TRANSPORT','ENTERTAINMENT','SHOPPING','UTILITIES','MEDICAL','TRAVEL','RENT','OTHER'];
const TIPS = [
  { icon:'🎯', title:'Split equally for simple bills', desc:'Use Equal split for restaurant bills, movie tickets or shared rides where everyone benefits the same.' },
  { icon:'📸', title:'Add expenses immediately', desc:"Add the expense right after paying so you don't forget. It takes 10 seconds!" },
  { icon:'💰', title:'Settle weekly', desc:'Settle up every week instead of letting debts pile up. Smaller amounts are easier to manage.' },
  { icon:'🔔', title:'Set your UPI ID', desc:'Set your UPI ID in Profile so others can pay you directly via GPay or PhonePe without asking.' },
  { icon:'📊', title:'Use the right split type', desc:'Custom split for unequal bills, Percentage for tip sharing, Individual items for grocery splits.' },
  { icon:'⭐', title:'Earn reward points', desc:'Pay your settlements quickly to earn reward points and build your zero-debt streak!' },
];
const MODES = [
  { id:'ocr',      emoji:'📸', label:'Scan Receipt',  sub:'Camera or upload' },
  { id:'voice',    emoji:'🎤', label:'Voice Command', sub:'Speak to add expense' },
  { id:'insights', emoji:'✦',  label:'AI Insights',   sub:'Spending analysis' },
  { id:'tips',     emoji:'💡', label:'Smart Tips',    sub:'Best practices' },
];

// ── Main ─────────────────────────────────────────────────────────────────────
export default function AIAssistant() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode]     = useState('home');
  const [groups, setGroups] = useState([]);

  // OCR
  const [ocrImage, setOcrImage]       = useState(null);
  const [ocrLoading, setOcrLoading]   = useState(false);
  const [ocrResult, setOcrResult]     = useState(null);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [showCamera, setShowCamera]   = useState(false);
  const [stream, setStream]           = useState(null);
  const videoRef  = useRef(null);
  const canvasRef = useRef(null);
  const fileRef   = useRef(null);

  // Full expense form state (mirrors GroupDetail exactly)
  const emptyForm = (memberList = []) => ({
    description: '', amount: '', category: 'FOOD', splitType: 'EQUAL', groupId: '',
    participantIds: memberList.map(m => m.id),
    customSplits:     memberList.map(m => ({ userId: m.id, amount: '' })),
    percentageSplits: memberList.map(m => ({ userId: m.id, percentage: '' })),
  });
  const [expForm, setExpForm]   = useState(emptyForm());
  const [members, setMembers]   = useState([]);  // members of selected group
  const [saving, setSaving]     = useState(false);
  const [expErr, setExpErr]     = useState('');
  const [showExpForm, setShowExpForm] = useState(false);

  // Voice
  const [listening, setListening]     = useState(false);
  const [transcript, setTranscript]   = useState('');
  const [voiceResult, setVoiceResult] = useState(null);
  const recognizerRef = useRef(null);
  const transcriptRef = useRef('');

  // AI insights
  const [insights, setInsights]             = useState([]);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [analyzing, setAnalyzing]           = useState(false);

  useEffect(() => {
    groupAPI.getAll().then(g => setGroups(Array.isArray(g) ? g : []));
  }, []);

  useEffect(() => {
    if (mode === 'insights') loadInsights();
    if (mode !== 'ocr' && stream) stopCamera();
  }, [mode]);

  // When group changes, load its members and reset splits
  const handleGroupChange = async (gId) => {
    setExpForm(f => ({ ...f, groupId: gId, participantIds: [], customSplits: [], percentageSplits: [] }));
    setMembers([]);
    if (!gId) return;
    try {
      const ml = await groupAPI.getMembers(gId);
      const memberList = Array.isArray(ml) ? ml : [];
      setMembers(memberList);
      setExpForm(f => ({
        ...f,
        groupId: gId,
        participantIds: memberList.map(m => m.id),
        customSplits:     memberList.map(m => ({ userId: m.id, amount: '' })),
        percentageSplits: memberList.map(m => ({ userId: m.id, percentage: '' })),
      }));
    } catch { toast.error('Failed to load group members'); }
  };

  const changeSplitType = type => {
    setExpForm(f => ({
      ...f, splitType: type,
      participantIds:   members.map(m => m.id),
      customSplits:     members.map(m => ({ userId: m.id, amount: '' })),
      percentageSplits: members.map(m => ({ userId: m.id, percentage: '' })),
    }));
  };

  const toggleParticipant = uid => {
    setExpForm(f => ({
      ...f,
      participantIds: f.participantIds.includes(uid)
        ? f.participantIds.filter(i => i !== uid)
        : [...f.participantIds, uid],
    }));
  };

  const equalShare = () => {
    const n = expForm.participantIds.length;
    const a = parseFloat(expForm.amount);
    if (!n || !a) return null;
    return (a / n).toFixed(2);
  };

  // ── OCR ──────────────────────────────────────────────────────────────────
  const startCamera = async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video:{ facingMode:'environment' } });
      setStream(s); setShowCamera(true);
      setTimeout(() => { if (videoRef.current) videoRef.current.srcObject = s; }, 100);
    } catch { toast.error('Camera access denied. Use file upload instead.'); }
  };

  const stopCamera = () => {
    stream?.getTracks().forEach(t => t.stop());
    setStream(null); setShowCamera(false);
  };

  const capturePhoto = () => {
    const video = videoRef.current, canvas = canvasRef.current;
    if (!video || !canvas) return;
    canvas.width = video.videoWidth; canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0);
    canvas.toBlob(blob => {
      setOcrImage(URL.createObjectURL(blob));
      runOCR(blob); stopCamera();
    }, 'image/jpeg', 0.9);
  };

  const handleFileUpload = e => {
    const file = e.target.files?.[0];
    if (!file) return;
    setOcrImage(URL.createObjectURL(file));
    runOCR(file);
  };

  const runOCR = async imageSource => {
    setOcrLoading(true); setOcrResult(null); setOcrProgress(0);
    try {
      const Tesseract = await loadTesseract();
      const result = await Tesseract.recognize(imageSource, 'eng', {
        logger: m => { if (m.status === 'recognizing text') setOcrProgress(Math.round(m.progress * 100)); }
      });
      const parsed = parseReceiptText(result.data.text);
      setOcrResult({ ...parsed, raw: result.data.text });
      // Pre-fill form with receipt description + total
      const desc = parsed.items.filter(i => !i.isTax)[0]?.name || 'Restaurant Bill';
      setExpForm(f => ({ ...f, description: desc, amount: parsed.total > 0 ? String(parsed.total) : '', category: 'FOOD' }));
      setShowExpForm(true);
      toast.success(`✅ Scanned! ${parsed.items.filter(i=>!i.isTax).length} items · Tax ₹${parsed.taxTotal} · Total ₹${parsed.total}`);
    } catch { toast.error('OCR failed — try a clearer image'); }
    finally { setOcrLoading(false); }
  };

  // ── Voice ────────────────────────────────────────────────────────────────
  const startListening = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { toast.error('Voice not supported. Use Chrome.'); return; }
    const rec = new SR();
    rec.lang = 'en-IN'; rec.continuous = false; rec.interimResults = true;
    rec.onstart  = () => setListening(true);
    rec.onresult = e => { const t = Array.from(e.results).map(r=>r[0].transcript).join(''); setTranscript(t); transcriptRef.current = t; };
    rec.onend    = () => {
      setListening(false);
      const ft = transcriptRef.current;
      if (ft) { const cmd = parseVoiceCommand(ft); setVoiceResult(cmd); handleVoiceCmd(cmd); }
    };
    rec.onerror  = () => { setListening(false); toast.error('Voice failed'); };
    recognizerRef.current = rec;
    rec.start(); setTranscript(''); transcriptRef.current = ''; setVoiceResult(null);
  };
  const stopListening = () => recognizerRef.current?.stop();

  const handleVoiceCmd = useCallback(cmd => {
    if (cmd.action === 'navigate')     { navigate(cmd.page); return; }
    if (cmd.action === 'balance_query') { toast('Redirecting to Settlements...', { icon:'💰' }); setTimeout(()=>navigate('/settlements'), 1200); return; }
    if (cmd.action === 'add_expense') {
      const mg = groups.find(g => g.name?.toLowerCase().includes(cmd.group?.toLowerCase()||''));
      setExpForm(f => ({ ...f, description:cmd.description, amount:String(cmd.amount), groupId:mg?.id||'' }));
      if (mg?.id) handleGroupChange(mg.id);
      setShowExpForm(true);
      toast.success(`Got it! ₹${cmd.amount} for "${cmd.description}". Select group & save.`);
    }
  }, [groups, navigate]);

  // ── Save Expense ─────────────────────────────────────────────────────────
  const validateExpense = () => {
    if (!expForm.description.trim()) return 'Description is required';
    const amt = parseFloat(expForm.amount);
    if (!amt || amt <= 0) return 'Enter a valid amount';
    if (!expForm.groupId) return 'Select a group';
    if (members.length === 0) return 'Group has no members loaded. Re-select the group.';
    if ((expForm.splitType==='EQUAL'||expForm.splitType==='PARTIAL') && expForm.participantIds.length===0)
      return 'Select at least one participant';
    if (expForm.splitType==='CUSTOM') {
      const sum = expForm.customSplits.reduce((s,x)=>s+parseFloat(x.amount||0),0);
      if (Math.abs(sum-amt)>0.5) return `Custom amounts must sum to ₹${amt} (currently ₹${sum.toFixed(2)})`;
    }
    if (expForm.splitType==='PERCENTAGE') {
      const sum = expForm.percentageSplits.reduce((s,x)=>s+parseFloat(x.percentage||0),0);
      if (Math.abs(sum-100)>0.5) return `Percentages must total 100% (currently ${sum.toFixed(1)}%)`;
    }
    return null;
  };

  const saveExpense = async () => {
    const err = validateExpense();
    if (err) { setExpErr(err); toast.error(err); return; }
    setSaving(true); setExpErr('');
    try {
      const payload = {
        description: expForm.description.trim(),
        amount:      parseFloat(expForm.amount),
        groupId:     parseInt(expForm.groupId),
        splitType:   expForm.splitType,
        category:    expForm.category,
      };
      if (expForm.splitType==='EQUAL'||expForm.splitType==='PARTIAL') {
        payload.participantIds = expForm.participantIds;
      } else if (expForm.splitType==='CUSTOM') {
        payload.customSplits = expForm.customSplits
          .filter(s=>parseFloat(s.amount||0)>0)
          .map(s=>({ userId:s.userId, amount:parseFloat(s.amount) }));
      } else if (expForm.splitType==='PERCENTAGE') {
        payload.percentageSplits = expForm.percentageSplits
          .filter(s=>parseFloat(s.percentage||0)>0)
          .map(s=>({ userId:s.userId, percentage:parseFloat(s.percentage) }));
      }
      await expenseAPI.create(payload);
      toast.success('Expense added! Settlements updated ✓');
      setOcrResult(null); setOcrImage(null);
      setTranscript(''); setVoiceResult(null);
      setShowExpForm(false);
      setExpForm(emptyForm());
      setMembers([]);
      setMode('home');
    } catch(err) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to add expense';
      setExpErr(String(msg)); toast.error(String(msg));
    } finally { setSaving(false); }
  };

  // ── AI insights ──────────────────────────────────────────────────────────
  const loadInsights = async () => {
    setInsightsLoading(true);
    const d = await aiAPI.getInsights();
    setInsights(Array.isArray(d) ? d : []);
    setInsightsLoading(false);
  };
  const runAnalysis = async () => {
    setAnalyzing(true); toast.loading('Running AI analysis...', { id:'ai' });
    try { await aiAPI.triggerAnalyze(); toast.success('Analysis complete!', { id:'ai' }); await loadInsights(); }
    catch { toast.error('Analysis failed', { id:'ai' }); }
    finally { setAnalyzing(false); }
  };
  const markInsightRead = async id => {
    await aiAPI.markRead(id);
    setInsights(prev => prev.map(i => i.id === id ? { ...i, isRead:true } : i));
  };
  const unreadCount = insights.filter(i => !i.isRead).length;

  // ── Full Expense Form (render inline to avoid re-mount on state change) ──
  const renderExpenseForm = () => (
    <div style={S.expFormWrap}>
      <div style={S.expFormTitle}>📝 Add Expense</div>

      {/* Description */}
      <div className="input-group">
        <label>Description *</label>
        <input className="input" placeholder="e.g. Restaurant Bill" autoFocus
          value={expForm.description}
          onChange={e => { setExpForm(f=>({...f,description:e.target.value})); setExpErr(''); }} />
      </div>

      {/* Amount + Category */}
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
        <div className="input-group">
          <label>Amount (₹) *</label>
          <input className="input" type="number" min="0.01" step="0.01" placeholder="0.00"
            value={expForm.amount}
            onChange={e => { setExpForm(f=>({...f,amount:e.target.value})); setExpErr(''); }} />
        </div>
        <div className="input-group">
          <label>Category</label>
          <select className="input" value={expForm.category} onChange={e=>setExpForm(f=>({...f,category:e.target.value}))}>
            {CATEGORIES.map(c => <option key={c} value={c}>{CAT_EMOJI[c]} {c}</option>)}
          </select>
        </div>
      </div>

      {/* Group selector */}
      <div className="input-group">
        <label>Group *</label>
        <select className="input" value={expForm.groupId} onChange={e => handleGroupChange(e.target.value)}>
          <option value="">— Select group —</option>
          {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
      </div>

      {/* Split type buttons */}
      {expForm.groupId && (
        <div className="input-group">
          <label>Split Type</label>
          <div style={S.splitGrid}>
            {[{t:'EQUAL',icon:'÷',l:'Equal'},{t:'PARTIAL',icon:'◑',l:'Some Pay'},{t:'CUSTOM',icon:'✎',l:'Custom ₹'},{t:'PERCENTAGE',icon:'%',l:'By %'}]
              .map(({t,icon,l}) => (
              <button key={t} type="button"
                style={{...S.splitBtn,...(expForm.splitType===t?S.splitBtnActive:{})}}
                onClick={() => changeSplitType(t)}>
                <span style={{fontSize:18}}>{icon}</span>
                <span style={{fontSize:12,fontWeight:600}}>{l}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Participants for EQUAL / PARTIAL */}
      {expForm.groupId && (expForm.splitType==='EQUAL'||expForm.splitType==='PARTIAL') && members.length>0 && (
        <div className="input-group">
          <label>
            {expForm.splitType==='PARTIAL' ? 'Who pays? (pick some)' : 'Split between:'}
            {equalShare() && <span style={{color:'var(--accent-bright)',fontWeight:600,marginLeft:8}}>₹{equalShare()} each</span>}
          </label>
          <div style={S.partGrid}>
            {members.map(m => (
              <button key={m.id} type="button"
                style={{...S.partBtn,...(expForm.participantIds.includes(m.id)?S.partBtnOn:{})}}
                onClick={() => toggleParticipant(m.id)}>
                <div style={S.partAv}>{m.name?.[0]?.toUpperCase()}</div>
                {m.name?.split(' ')[0]}
                {expForm.participantIds.includes(m.id) && <span style={{color:'var(--success)',fontSize:11}}>✓</span>}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Custom amounts */}
      {expForm.groupId && expForm.splitType==='CUSTOM' && (
        <div className="input-group">
          <label>Amount per person <span style={{color:'var(--text-muted)',fontSize:12}}>(must total ₹{expForm.amount||'?'})</span></label>
          {members.map(m => (
            <div key={m.id} style={{display:'flex',alignItems:'center',gap:10,marginBottom:8}}>
              <div className="avatar" style={{width:28,height:28,fontSize:11,flexShrink:0}}>{m.name?.[0]}</div>
              <span style={{flex:1,fontSize:13,color:'var(--text-secondary)'}}>{m.name}</span>
              <input className="input" type="number" min="0" step="0.01" placeholder="0.00"
                style={{width:100,padding:'6px 10px'}}
                value={expForm.customSplits.find(s=>s.userId===m.id)?.amount||''}
                onChange={e=>setExpForm(f=>({...f,customSplits:f.customSplits.map(s=>s.userId===m.id?{...s,amount:e.target.value}:s)}))} />
            </div>
          ))}
          <div style={{fontSize:12,fontWeight:600,color:Math.abs(expForm.customSplits.reduce((s,x)=>s+parseFloat(x.amount||0),0)-parseFloat(expForm.amount||0))<0.5?'var(--success)':'var(--warning)'}}>
            Sum: ₹{expForm.customSplits.reduce((s,x)=>s+parseFloat(x.amount||0),0).toFixed(2)} / ₹{expForm.amount||0}
          </div>
        </div>
      )}

      {/* Percentage splits */}
      {expForm.groupId && expForm.splitType==='PERCENTAGE' && (
        <div className="input-group">
          <label>Percentage per person <span style={{color:'var(--text-muted)',fontSize:12}}>(total = 100%)</span></label>
          {members.map(m => (
            <div key={m.id} style={{display:'flex',alignItems:'center',gap:10,marginBottom:8}}>
              <div className="avatar" style={{width:28,height:28,fontSize:11,flexShrink:0}}>{m.name?.[0]}</div>
              <span style={{flex:1,fontSize:13,color:'var(--text-secondary)'}}>{m.name}</span>
              <div style={{display:'flex',alignItems:'center',gap:4}}>
                <input className="input" type="number" min="0" max="100" step="1" placeholder="0"
                  style={{width:70,padding:'6px 10px'}}
                  value={expForm.percentageSplits.find(s=>s.userId===m.id)?.percentage||''}
                  onChange={e=>setExpForm(f=>({...f,percentageSplits:f.percentageSplits.map(s=>s.userId===m.id?{...s,percentage:e.target.value}:s)}))} />
                <span style={{fontSize:13,color:'var(--text-muted)'}}>%</span>
                {expForm.amount && expForm.percentageSplits.find(s=>s.userId===m.id)?.percentage && (
                  <span style={{fontSize:11,color:'var(--accent-bright)',width:55}}>
                    ₹{(parseFloat(expForm.amount)*parseFloat(expForm.percentageSplits.find(s=>s.userId===m.id).percentage)/100).toFixed(0)}
                  </span>
                )}
              </div>
            </div>
          ))}
          <div style={{fontSize:12,fontWeight:600,color:Math.abs(expForm.percentageSplits.reduce((s,x)=>s+parseFloat(x.percentage||0),0)-100)<0.5?'var(--success)':'var(--warning)'}}>
            Total: {expForm.percentageSplits.reduce((s,x)=>s+parseFloat(x.percentage||0),0).toFixed(1)}%
          </div>
        </div>
      )}

      {expErr && <div style={S.errBox}>⚠ {expErr}</div>}

      <div style={{display:'flex',gap:10}}>
        <button className="btn btn-ghost" onClick={() => { setShowExpForm(false); setExpErr(''); }}>Cancel</button>
        <button className="btn btn-primary" style={{flex:1}} onClick={saveExpense} disabled={saving}>
          {saving ? 'Adding...' : '+ Add Expense'}
        </button>
      </div>
    </div>
  );

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div style={S.page}>
      <div style={S.header}>
        <div>
          <h1 style={S.title}>✦ AI Assistant</h1>
          <p style={S.sub}>Scan receipts · Voice commands · Smart insights</p>
        </div>
        {mode !== 'home' && (
          <button className="btn btn-ghost" onClick={() => { setMode('home'); stopCamera(); setShowExpForm(false); }}>← Back</button>
        )}
      </div>

      {/* Home mode selector */}
      {mode === 'home' && (
        <div style={S.modeGrid}>
          {MODES.map(m => (
            <button key={m.id} style={S.modeCard} onClick={() => setMode(m.id)}>
              <div style={S.modeEmoji}>{m.emoji}</div>
              <div style={S.modeLabel}>{m.label}</div>
              <div style={S.modeSub}>{m.sub}</div>
              {m.id === 'insights' && unreadCount > 0 && <span style={S.modeBadge}>{unreadCount} new</span>}
            </button>
          ))}
        </div>
      )}

      {/* OCR mode */}
      {mode === 'ocr' && (
        <div style={S.section}>
          <h2 style={S.secTitle}>📸 Scan Receipt</h2>

          {showCamera && (
            <div style={S.cameraBox}>
              <video ref={videoRef} autoPlay playsInline style={S.video} />
              <canvas ref={canvasRef} style={{display:'none'}} />
              <div style={S.cameraControls}>
                <button style={S.captureBtn} onClick={capturePhoto}>📷 Capture</button>
                <button className="btn btn-ghost" onClick={stopCamera}>Cancel</button>
              </div>
            </div>
          )}

          {ocrImage && !showCamera && (
            <div style={S.previewBox}>
              <img src={ocrImage} alt="receipt" style={S.previewImg} />
            </div>
          )}

          {!showCamera && !ocrLoading && !showExpForm && (
            <div style={S.uploadBtns}>
              <button className="btn btn-primary" onClick={startCamera}>📷 Use Camera</button>
              <button className="btn btn-ghost" onClick={() => fileRef.current?.click()}>📁 Upload Image</button>
              <input ref={fileRef} type="file" accept="image/*" style={{display:'none'}} onChange={handleFileUpload} />
            </div>
          )}

          {ocrLoading && (
            <div style={S.progressBox}>
              <div style={S.progressLabel}>Reading receipt... {ocrProgress}%</div>
              <div style={S.progressTrack}><div style={{...S.progressBar,width:`${ocrProgress}%`}} /></div>
            </div>
          )}

          {/* Scanned items table */}
          {ocrResult && !ocrLoading && (
            <div style={S.ocrResult}>
              {ocrResult.taxTotal > 0 && (
                <div style={{background:'rgba(108,99,255,0.1)',border:'1px solid var(--accent-dim)',borderRadius:10,padding:'8px 12px',marginBottom:10,fontSize:13}}>
                  💡 Includes tax: <b style={{color:'var(--accent-bright)'}}>₹{ocrResult.taxTotal}</b> (CGST/SGST/GST)
                </div>
              )}
              <div style={S.ocrResultTitle}>✅ Receipt scanned!</div>
              {ocrResult.items.length > 0 && (
                <div style={S.ocrItems}>
                  {ocrResult.items.filter(i => !i.isTax).map((item, i) => (
                    <div key={i} style={S.ocrItem}>
                      <span>{item.name}</span>
                      <span style={{fontWeight:700,color:'var(--accent-bright)'}}>₹{item.amount}</span>
                    </div>
                  ))}
                  {ocrResult.items.filter(i => i.isTax).map((item, i) => (
                    <div key={'t'+i} style={{...S.ocrItem,color:'var(--text-muted)'}}>
                      <span>{item.name}</span>
                      <span style={{fontWeight:600}}>₹{item.amount}</span>
                    </div>
                  ))}
                  <div style={{...S.ocrItem,borderTop:'2px solid var(--border)',paddingTop:8,marginTop:4}}>
                    <span style={{fontWeight:700,fontSize:15}}>Total</span>
                    <span style={{fontWeight:800,color:'var(--success)',fontSize:20}}>₹{ocrResult.total}</span>
                  </div>
                </div>
              )}
              {!showExpForm && (
                <button className="btn btn-primary" style={{marginTop:14,width:'100%'}}
                  onClick={() => setShowExpForm(true)}>
                  ➕ Add as Expense
                </button>
              )}
            </div>
          )}

          {/* Full expense form */}
          {showExpForm && renderExpenseForm()}

          {!ocrResult && !ocrLoading && !showCamera && (
            <div style={S.hint}>
              <span style={{fontSize:40}}>📄</span>
              <p style={{color:'var(--text-muted)',fontSize:14,textAlign:'center'}}>
                Take a photo of any bill or receipt.<br />The AI will extract all items, tax and total.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Voice mode */}
      {mode === 'voice' && (
        <div style={S.section}>
          <h2 style={S.secTitle}>🎤 Voice Command</h2>
          <div style={S.voiceCenter}>
            <button style={{...S.micBtn,...(listening?S.micActive:{})}}
              onClick={listening ? stopListening : startListening}>
              <span style={{fontSize:48}}>{listening ? '⏹' : '🎤'}</span>
              <span style={{fontSize:14,fontWeight:600,marginTop:8}}>{listening ? 'Tap to stop' : 'Tap to speak'}</span>
              {listening && <div style={S.ripple} />}
            </button>
            {transcript && (
              <div style={S.transcript}>
                <div style={{fontSize:12,color:'var(--text-muted)',marginBottom:6}}>You said:</div>
                <div style={{fontSize:16,color:'var(--text-primary)',fontStyle:'italic'}}>"{transcript}"</div>
              </div>
            )}
            {voiceResult?.action === 'add_expense' && showExpForm && renderExpenseForm()}
            {voiceResult?.action === 'unknown' && (
              <div style={S.voiceResultBox}>
                <div style={{color:'var(--warning)',fontSize:13,marginBottom:8}}>⚠ Couldn't understand. Try:</div>
                <div style={{fontSize:12,color:'var(--text-muted)',lineHeight:1.8}}>
                  • "Add expense 500 for dinner in Goa Trip"<br />
                  • "Add bill of 1200 for hotel"<br />
                  • "Show groups" · "Show settlements"
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* AI insights mode */}
      {mode === 'insights' && (
        <div style={S.section}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:16}}>
            <h2 style={S.secTitle}>✦ AI Insights</h2>
            <button className="btn btn-ghost" style={{fontSize:13}} onClick={runAnalysis} disabled={analyzing}>
              {analyzing ? 'Analyzing...' : '↻ Refresh'}
            </button>
          </div>
          {insightsLoading ? (
            [1,2,3].map(i=><div key={i} className="skeleton" style={{height:80,borderRadius:12,marginBottom:10}}/>)
          ) : insights.length === 0 ? (
            <div style={S.hint}>
              <span style={{fontSize:36}}>✦</span>
              <p style={{color:'var(--text-muted)',fontSize:14,textAlign:'center'}}>No insights yet.<br/>Add expenses first, then tap Refresh.</p>
              <button className="btn btn-primary" onClick={runAnalysis}>Run Analysis</button>
            </div>
          ) : insights.map(ins => (
            <div key={ins.id} className="card" style={{...S.insightCard,...(ins.isRead?{opacity:0.6}:{})}}
              onClick={() => markInsightRead(ins.id)}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:12}}>
                <div>
                  <div style={{fontSize:12,color:'var(--accent-bright)',fontWeight:700,letterSpacing:'0.5px',marginBottom:4}}>{ins.insightType}</div>
                  <div style={{fontSize:14,color:'var(--text-primary)',lineHeight:1.5}}>{ins.message}</div>
                </div>
                {!ins.isRead && <span style={{width:8,height:8,borderRadius:'50%',background:'var(--accent)',flexShrink:0,marginTop:4}}/>}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tips mode */}
      {mode === 'tips' && (
        <div style={S.section}>
          <h2 style={S.secTitle}>💡 Smart Tips</h2>
          {TIPS.map((tip,i) => (
            <div key={i} className="card" style={{marginBottom:12,padding:'16px 20px'}}>
              <div style={{display:'flex',gap:14,alignItems:'flex-start'}}>
                <span style={{fontSize:24,flexShrink:0}}>{tip.icon}</span>
                <div>
                  <div style={{fontWeight:700,fontSize:14,color:'var(--text-primary)',marginBottom:4}}>{tip.title}</div>
                  <div style={{fontSize:13,color:'var(--text-muted)',lineHeight:1.6}}>{tip.desc}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const S = {
  page:        { maxWidth:1200, margin:'0', padding: '16px 80px 40px', animation:'fadeUp 0.4s ease' },
  header:      { display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:24, flexWrap:'wrap', gap:10 },
  title:       { fontFamily:'var(--font-display)', fontWeight:800, fontSize:26, color:'var(--text-primary)' },
  sub:         { color:'var(--text-muted)', fontSize:13, marginTop:4 },
  modeGrid:    { display:'grid', gridTemplateColumns:'repeat(2,1fr)', gap:14 },
  modeCard:    { background:'var(--bg-card)', border:'1px solid var(--border)', borderRadius:16, padding:'24px 16px', cursor:'pointer', textAlign:'center', position:'relative', transition:'all 0.2s' },
  modeEmoji:   { fontSize:36, marginBottom:10 },
  modeLabel:   { fontFamily:'var(--font-display)', fontWeight:700, fontSize:15, color:'var(--text-primary)', marginBottom:4 },
  modeSub:     { fontSize:12, color:'var(--text-muted)' },
  modeBadge:   { position:'absolute', top:10, right:10, background:'var(--accent)', color:'white', borderRadius:20, padding:'2px 8px', fontSize:10, fontWeight:700 },
  section:     { display:'flex', flexDirection:'column', gap:14 },
  secTitle:    { fontFamily:'var(--font-display)', fontWeight:700, fontSize:18, color:'var(--text-primary)', margin:'0 0 4px 0' },
  cameraBox:   { position:'relative', borderRadius:14, overflow:'hidden', background:'#000' },
  video:       { width:'100%', display:'block', maxHeight:320, objectFit:'cover' },
  cameraControls: { position:'absolute', bottom:14, left:0, right:0, display:'flex', justifyContent:'center', gap:12 },
  captureBtn:  { background:'white', color:'#111', border:'none', borderRadius:30, padding:'10px 24px', fontWeight:700, fontSize:15, cursor:'pointer' },
  previewBox:  { borderRadius:14, overflow:'hidden', maxHeight:280 },
  previewImg:  { width:'100%', objectFit:'contain', display:'block' },
  uploadBtns:  { display:'flex', gap:10, flexWrap:'wrap' },
  progressBox: { background:'var(--bg-card)', borderRadius:12, padding:20 },
  progressLabel: { fontSize:13, color:'var(--text-muted)', marginBottom:10 },
  progressTrack: { height:8, background:'var(--bg-secondary)', borderRadius:4, overflow:'hidden' },
  progressBar: { height:'100%', background:'linear-gradient(90deg, var(--accent), var(--accent-bright))', borderRadius:4, transition:'width 0.3s' },
  ocrResult:   { background:'var(--bg-card)', border:'1px solid var(--border)', borderRadius:14, padding:16 },
  ocrResultTitle: { fontFamily:'var(--font-display)', fontWeight:700, fontSize:15, color:'var(--success)', marginBottom:12 },
  ocrItems:    { display:'flex', flexDirection:'column', gap:0 },
  ocrItem:     { display:'flex', justifyContent:'space-between', alignItems:'center', padding:'8px 0', borderBottom:'1px solid var(--border)', fontSize:14, color:'var(--text-primary)' },
  hint:        { display:'flex', flexDirection:'column', alignItems:'center', gap:12, padding:'40px 20px', textAlign:'center' },
  // Full expense form styles
  expFormWrap: { background:'var(--bg-card)', border:'1px solid var(--border)', borderRadius:14, padding:20, display:'flex', flexDirection:'column', gap:16, marginTop:12 },
  expFormTitle:{ fontFamily:'var(--font-display)', fontWeight:700, fontSize:16, color:'var(--text-primary)' },
  splitGrid:   { display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:8, marginTop:6 },
  splitBtn:    { display:'flex', flexDirection:'column', alignItems:'center', gap:4, padding:'10px 6px', borderRadius:10, border:'1px solid var(--border)', background:'var(--bg-secondary)', cursor:'pointer', color:'var(--text-secondary)', transition:'all 0.15s' },
  splitBtnActive: { background:'var(--accent-dim)', borderColor:'var(--accent)', color:'var(--accent-bright)' },
  partGrid:    { display:'flex', flexWrap:'wrap', gap:8, marginTop:6 },
  partBtn:     { display:'flex', alignItems:'center', gap:7, padding:'7px 12px', borderRadius:20, border:'1px solid var(--border)', background:'var(--bg-secondary)', cursor:'pointer', fontSize:13, fontFamily:'var(--font-body)', color:'var(--text-secondary)', transition:'all 0.15s' },
  partBtnOn:   { background:'var(--accent-dim)', borderColor:'var(--accent)', color:'var(--accent-bright)' },
  partAv:      { width:22, height:22, borderRadius:'50%', background:'var(--accent-dim)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:11, fontWeight:700 },
  errBox:      { background:'rgba(255,107,107,0.1)', border:'1px solid rgba(255,107,107,0.3)', borderRadius:8, padding:'10px 14px', fontSize:13, color:'var(--danger)' },
  insightCard: { padding:'14px 16px', marginBottom:8, cursor:'pointer' },
  // Voice
  voiceCenter: { display:'flex', flexDirection:'column', alignItems:'center', gap:20, paddingTop:20 },
  micBtn:      { width:120, height:120, borderRadius:'50%', background:'var(--bg-card)', border:'3px solid var(--border)', cursor:'pointer', display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', position:'relative', transition:'all 0.2s' },
  micActive:   { borderColor:'var(--accent)', background:'var(--accent-dim)', boxShadow:'0 0 0 12px rgba(108,99,255,0.15)' },
  ripple:      { position:'absolute', inset:-12, borderRadius:'50%', border:'2px solid var(--accent)', animation:'ripple 1s infinite', opacity:0.5 },
  transcript:  { background:'var(--bg-card)', border:'1px solid var(--border)', borderRadius:12, padding:'14px 18px', maxWidth:400, width:'100%', textAlign:'center' },
  voiceResultBox: { background:'var(--bg-card)', border:'1px solid var(--border)', borderRadius:12, padding:16, width:'100%', maxWidth:400 },
};