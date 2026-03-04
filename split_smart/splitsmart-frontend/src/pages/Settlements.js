import React,{useState,useEffect}from 'react';
import{settlementAPI,groupAPI}from '../services/api';
import toast from 'react-hot-toast';

const METHODS=[
  {id:'GPAY',l:'GPay',i:'🟦',c:'#1a73e8'},{id:'PHONEPE',l:'PhonePe',i:'🟣',c:'#5f259f'},
  {id:'PAYTM',l:'Paytm',i:'🔵',c:'#00b9f1'},{id:'CASH',l:'Cash',i:'💵',c:'#00d4aa'},{id:'BANK',l:'Bank',i:'🏦',c:'#ffb347'},
];
function pay(link,app){
  if(!link){toast.error('No UPI ID — ask them to set it in Profile');return}
  if(/Android|iPhone|iPad/i.test(navigator.userAgent)){window.location.href=link}
  else{toast(`Open ${app} on mobile for direct payment`,{icon:'📱',duration:3000});window.open({GPay:'https://pay.google.com',PhonePe:'https://phon.pe',Paytm:'https://paytm.com'}[app],'_blank')}
}

export default function Settlements(){
  const[settlements,setSettlements]=useState([]);const[groups,setGroups]=useState([]);
  const[active,setActive]=useState('all');const[loading,setLoading]=useState(true);
  const[modal,setModal]=useState(null);const[method,setMethod]=useState('GPAY');
  const[txId,setTxId]=useState('');const[settling,setSettling]=useState(false);

  useEffect(()=>{load()},[]);
  const load=async()=>{
    setLoading(true);
    const[s,g]=await Promise.all([settlementAPI.getPending(),groupAPI.getAll()]);
    setSettlements(Array.isArray(s)?s:[]);setGroups(Array.isArray(g)?g:[]);setLoading(false);
  };

  const settle=async()=>{
    if(!modal)return;setSettling(true);
    try{await settlementAPI.settle(modal.id,method,txId||null);toast.success('Recorded! +10 pts 🎉');setModal(null);load()}
    catch(e){toast.error(e?.response?.data?.message||'Failed')}finally{setSettling(false)}
  };

  const filtered=active==='all'?settlements:settlements.filter(s=>String(s.groupId)===String(active));
  const pending=filtered.filter(s=>s.status!=='COMPLETED'&&s.status!=='PAID');
  const done=filtered.filter(s=>s.status==='COMPLETED'||s.status==='PAID');
  const total=pending.reduce((a,s)=>a+Number(s.amount||0),0);

  return(
    <div className="pg-md" style={{maxWidth: 1200,padding: '16px 80px 40px'}}>
      <div className="ph">
        <div><h1>Settlements</h1>
          <p>{pending.length} pending{total>0&&<span style={{color:'var(--red)',marginLeft:6}}>· ₹{total.toLocaleString()}</span>}</p>
        </div>
      </div>

      <div className="htabs" style={{marginBottom:20}}>
        <button className={`htab${active==='all'?' on':''}`} onClick={()=>setActive('all')}>All Groups</button>
        {groups.map(g=><button key={g.id} className={`htab${String(active)===String(g.id)?' on':''}`} onClick={()=>setActive(g.id)}>{g.name}</button>)}
      </div>

      {loading?[1,2,3].map(i=><div key={i} className="skeleton" style={{height:88,borderRadius:13,marginBottom:9}}/>):<>
        {pending.length>0&&<div style={{marginBottom:24}}>
          <div className="stitle">⏳ Pending ({pending.length})</div>
          {pending.map(s=>(
            <div key={s.id} className="card" style={{display:'flex',flexWrap:'wrap',alignItems:'center',gap:12,padding:'14px 16px',marginBottom:9}}>
              <div className="row gap2" style={{flexShrink:0}}>
                <div className="avatar" style={{background:'rgba(255,107,107,.15)',color:'var(--red)'}}>{s.fromUser?.name?.[0]||'?'}</div>
                <span style={{color:'var(--text-3)',fontSize:16}}>→</span>
                <div className="avatar" style={{background:'rgba(0,212,170,.15)',color:'var(--green)'}}>{s.toUser?.name?.[0]||'?'}</div>
              </div>
              <div style={{flex:'1 1 120px',minWidth:0}}>
                <div style={{fontSize:13,marginBottom:3}}><b style={{color:'var(--red)'}}>{s.fromUser?.name}</b><span style={{color:'var(--text-3)'}}> owes </span><b style={{color:'var(--green)'}}>{s.toUser?.name}</b></div>
                <span style={{fontSize:11,color:'var(--text-3)',background:'var(--bg-secondary)',padding:'1px 7px',borderRadius:5}}>{s.groupName||'Group'}</span>
              </div>
              <div style={{textAlign:'right',flexShrink:0}}>
                <div style={{fontFamily:'var(--fd)',fontWeight:700,fontSize:18,color:'var(--red)',marginBottom:5}}>₹{Number(s.amount||0).toLocaleString()}</div>
                <div className="row gap1" style={{justifyContent:'flex-end',flexWrap:'wrap'}}>
                  <button className="btn btn-xs" style={{background:'#1a73e8',color:'#fff',border:'none'}} onClick={()=>pay(s.googlePayLink,'GPay')}>G GPay</button>
                  <button className="btn btn-xs" style={{background:'#5f259f',color:'#fff',border:'none'}} onClick={()=>pay(s.phonePeLink,'PhonePe')}>⚡ PhonePe</button>
                  <button className="btn btn-xs" style={{background:'#00b9f1',color:'#fff',border:'none'}} onClick={()=>pay(s.paytmLink,'Paytm')}>Paytm</button>
                  <button className="btn btn-xs" style={{background:'var(--green)',color:'#fff',border:'none'}} onClick={()=>{setModal(s);setMethod('GPAY');setTxId('')}}>✓ Paid</button>
                </div>
              </div>
            </div>
          ))}
        </div>}

        {done.length>0&&<div>
          <div className="stitle" style={{opacity:.6}}>✅ Settled ({done.length})</div>
          {done.map(s=>(
            <div key={s.id} className="card" style={{display:'flex',alignItems:'center',gap:12,padding:'12px 16px',marginBottom:8,opacity:.55}}>
              <div className="row gap2"><div className="avatar">{s.fromUser?.name?.[0]||'?'}</div><span style={{color:'var(--text-3)'}}>→</span><div className="avatar">{s.toUser?.name?.[0]||'?'}</div></div>
              <div style={{flex:1}}><div style={{fontSize:13}}><b>{s.fromUser?.name}</b><span style={{color:'var(--text-3)'}}> paid </span><b>{s.toUser?.name}</b></div></div>
              <div><div style={{fontFamily:'var(--fd)',fontWeight:700,color:'var(--green)',fontSize:16}}>₹{Number(s.amount||0).toLocaleString()}</div><span className="badge b-ok" style={{fontSize:10}}>✓ Settled</span></div>
            </div>
          ))}
        </div>}

        {pending.length===0&&done.length===0&&<div style={{display:'flex',flexDirection:'column',alignItems:'center',padding:'70px 0',gap:8,textAlign:'center'}}>
          <div style={{fontSize:48}}>🎉</div>
          <h3 style={{fontFamily:'var(--fd)',fontWeight:700,color:'var(--text-1)'}}>All clear!</h3>
          <p style={{color:'var(--text-3)',fontSize:13}}>No settlements found.</p>
        </div>}
      </>}

      {modal&&<div className="ov" onClick={()=>setModal(null)}>
        <div className="mo" onClick={e=>e.stopPropagation()}>
          <div className="mo-title">Record Payment</div>
          <div style={{background:'var(--bg-secondary)',borderRadius:12,padding:14,marginBottom:18}}>
            <div className="row gap3">
              <div className="avatar" style={{background:'rgba(255,107,107,.2)',color:'var(--red)'}}>{modal.fromUser?.name?.[0]}</div>
              <div style={{flex:1}}><div style={{fontWeight:600,fontSize:13,color:'var(--text-1)'}}>{modal.fromUser?.name}</div><div style={{fontSize:11,color:'var(--text-3)'}}>paying</div></div>
              <div style={{fontFamily:'var(--fd)',fontWeight:800,fontSize:22,color:'var(--accent-b)'}}>₹{Number(modal.amount||0).toLocaleString()}</div>
              <div style={{flex:1,textAlign:'right'}}><div style={{fontWeight:600,fontSize:13,color:'var(--text-1)'}}>{modal.toUser?.name}</div><div style={{fontSize:11,color:'var(--text-3)'}}>receiving</div></div>
              <div className="avatar" style={{background:'rgba(0,212,170,.2)',color:'var(--green)'}}>{modal.toUser?.name?.[0]}</div>
            </div>
          </div>

          <div style={{background:'rgba(108,99,255,.06)',border:'1px solid var(--border)',borderRadius:12,padding:14,marginBottom:16}}>
            <div style={{fontWeight:700,fontSize:13,color:'var(--text-1)',marginBottom:10}}>💸 Pay directly</div>
            <div className="g3" style={{gap:9}}>
              {[{l:'Google Pay',c:'#1a73e8',lk:modal.googlePayLink,a:'GPay'},{l:'PhonePe',c:'#5f259f',lk:modal.phonePeLink,a:'PhonePe'},{l:'Paytm',c:'#00b9f1',lk:modal.paytmLink,a:'Paytm'}].map((b,i)=>(
                <button key={i} onClick={()=>pay(b.lk,b.a)}
                  style={{display:'flex',flexDirection:'column',alignItems:'center',gap:5,padding:'12px 6px',borderRadius:11,background:b.c,color:'#fff',border:'none',cursor:'pointer',fontWeight:700,fontSize:12,fontFamily:'var(--fb)'}}>
                  <span style={{fontSize:18}}>💳</span><span>{b.l}</span>
                  {!b.lk&&<span style={{fontSize:9,opacity:.75}}>No UPI set</span>}
                </button>
              ))}
            </div>
          </div>

          <div className="ig" style={{marginBottom:14}}>
            <label>How did you pay?</label>
            <div style={{display:'grid',gridTemplateColumns:'repeat(5,1fr)',gap:7,marginTop:6}}>
              {METHODS.map(m=>(
                <button key={m.id} onClick={()=>setMethod(m.id)}
                  style={{display:'flex',flexDirection:'column',alignItems:'center',gap:3,padding:'9px 3px',borderRadius:9,border:`${method===m.id?2:1}px solid ${method===m.id?m.c:'var(--border)'}`,background:method===m.id?'var(--accent-dim)':'var(--bg-secondary)',cursor:'pointer',fontFamily:'var(--fb)'}}>
                  <span style={{fontSize:16}}>{m.i}</span>
                  <span style={{fontSize:10,fontWeight:600,color:method===m.id?'var(--accent-b)':'var(--text-2)'}}>{m.l}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="ig" style={{marginBottom:18}}>
            <label>Transaction ID <span style={{color:'var(--text-3)',fontWeight:400}}>(optional)</span></label>
            <input className="inp" placeholder="UPI ref / TXN ID" value={txId} onChange={e=>setTxId(e.target.value)}/>
          </div>

          <div className="row gap2" style={{justifyContent:'flex-end'}}>
            <button className="btn bg" onClick={()=>setModal(null)}>Cancel</button>
            <button className="btn bp" onClick={settle} disabled={settling}>{settling?'Recording...':'✓ Confirm'}</button>
          </div>
        </div>
      </div>}
    </div>
  );
}
