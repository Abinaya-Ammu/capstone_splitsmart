import React,{useState,useEffect}from 'react';
import{useNavigate}from 'react-router-dom';
import{userAPI}from '../services/api';
import toast from 'react-hot-toast';

const UPI_APPS=[
  {s:'@okicici',l:'Google Pay',c:'#1a73e8'},{s:'@ybl',l:'PhonePe',c:'#5f259f'},{s:'@paytm',l:'Paytm',c:'#00b9f1'},
];

export default function Profile(){
  const navigate=useNavigate();
  const[profile,setProfile]=useState(null);
  const[form,setForm]=useState({name:'',phone:'',place:'',upiId:''});
  const[upi,setUpi]=useState('');const[saving,setSaving]=useState(false);const[savingUpi,setSavingUpi]=useState(false);
  const[photo,setPhoto]=useState(null);const[uploadingPhoto,setUploadingPhoto]=useState(false);

  useEffect(()=>{load()},[]);
  const load=async()=>{
    const d=await userAPI.getMe();
    if(d){setProfile(d);setForm({name:d.name||'',phone:d.phone||'',place:d.place||'',upiId:d.upiId||''});setUpi(d.upiId||'')}
  };

  const saveProfile=async(e)=>{
    e.preventDefault();setSaving(true);
    try{const u=await userAPI.updateProfile(form);setProfile(u);const s=JSON.parse(localStorage.getItem('user')||'{}');localStorage.setItem('user',JSON.stringify({...s,...u}));toast.success('Profile saved ✓')}
    catch{toast.error('Failed to save')}finally{setSaving(false)}
  };

  const saveUpi=async()=>{
    if(!upi.trim()){toast.error('Enter a UPI ID');return}
    if(!upi.includes('@')){toast.error('UPI ID must contain @ (e.g. name@okicici)');return}
    setSavingUpi(true);
    try{const u=await userAPI.updateUpi(upi.trim());setProfile(u);setForm(f=>({...f,upiId:upi.trim()}));toast.success('UPI ID saved ✅')}
    catch{toast.error('Failed to save UPI')}finally{setSavingUpi(false)}
  };

  const quickUpi=(suffix)=>{
    const base=upi.includes('@')?upi.split('@')[0]:(profile?.phone||profile?.name?.replace(/\s/g,'').toLowerCase()||'');
    setUpi(base+suffix);
  };

  const handlePhotoUpload=async(e)=>{
    const file=e.target.files?.[0];if(!file)return;
    if(file.size>2*1024*1024){toast.error('Image must be under 2MB');return}
    setUploadingPhoto(true);
    const reader=new FileReader();
    reader.onload=async()=>{
      try{
        const b64=reader.result;
        const u=await userAPI.updateProfile({...form,profilePicture:b64});
        setProfile(u);setPhoto(b64);
        const s=JSON.parse(localStorage.getItem('user')||'{}');
        localStorage.setItem('user',JSON.stringify({...s,...u}));
        toast.success('Photo updated!');
      }catch{toast.error('Failed to upload photo')}finally{setUploadingPhoto(false)}
    };
    reader.readAsDataURL(file);
  };

  const photoSrc=photo||profile?.profilePicture;

  return(
    <div className="pg-sm" style={{maxWidth: 1200,padding: '16px 80px 40px'}}>
      <div className="ph"><h1>Profile</h1></div>

      {/* Photo */}
      <div className="card" style={{marginBottom:16,display:'flex',alignItems:'center',gap:20,flexWrap:'wrap'}}>
        <div style={{position:'relative',flexShrink:0}}>
          {photoSrc
            ?<img src={photoSrc} alt="profile" style={{width:72,height:72,borderRadius:'50%',objectFit:'cover',border:'3px solid var(--accent)'}}/>
            :<div style={{width:72,height:72,borderRadius:'50%',background:'var(--accent-dim)',border:'3px solid var(--accent)',display:'flex',alignItems:'center',justifyContent:'center',fontFamily:'var(--fd)',fontWeight:800,fontSize:28,color:'var(--accent-b)'}}>{profile?.name?.[0]?.toUpperCase()||'?'}</div>}
          <label style={{position:'absolute',bottom:0,right:0,background:'var(--accent)',borderRadius:'50%',width:22,height:22,display:'flex',alignItems:'center',justifyContent:'center',cursor:'pointer',fontSize:12}}>
            📷<input type="file" accept="image/*" style={{display:'none'}} onChange={handlePhotoUpload}/>
          </label>
        </div>
        <div>
          <div style={{fontFamily:'var(--fd)',fontWeight:700,fontSize:17,color:'var(--text-1)'}}>{profile?.name||'—'}</div>
          <div style={{fontSize:13,color:'var(--text-3)'}}>{profile?.email||''}</div>
          {uploadingPhoto&&<div style={{fontSize:12,color:'var(--accent-b)',marginTop:4}}>Uploading...</div>}
        </div>
      </div>

      {/* UPI */}
      <div className="card" style={{marginBottom:16,border:'1px solid rgba(108,99,255,.35)'}}>
        <div className="row-sb" style={{marginBottom:12,flexWrap:'wrap',gap:8}}>
          <div>
            <div style={{fontFamily:'var(--fd)',fontWeight:700,fontSize:16,color:'var(--text-1)',marginBottom:3}}>💳 UPI ID for Payments</div>
            <div style={{fontSize:12,color:'var(--text-3)'}}>Let others pay you via GPay, PhonePe &amp; Paytm</div>
          </div>
          {form.upiId&&<span className="badge b-ok">✅ Set</span>}
        </div>
        <div className="row gap2" style={{marginBottom:10,flexWrap:'wrap'}}>
          <span style={{fontSize:12,color:'var(--text-3)'}}>Quick:</span>
          {UPI_APPS.map(a=><button key={a.s} style={{fontSize:11,padding:'4px 10px',borderRadius:7,background:a.c,color:'#fff',border:'none',cursor:'pointer',fontWeight:700}} onClick={()=>quickUpi(a.s)}>{a.l}</button>)}
        </div>
        <div className="row gap2" style={{flexWrap:'wrap'}}>
          <input className="inp" style={{flex:'1 1 200px'}} placeholder="e.g. name@okicici" value={upi} onChange={e=>setUpi(e.target.value)}/>
          <button className="btn bp" onClick={saveUpi} disabled={savingUpi}>{savingUpi?'Saving...':'Save UPI'}</button>
        </div>
        {upi&&<div style={{fontSize:11,color:'var(--text-3)',marginTop:7,fontFamily:'monospace'}}>upi://pay?pa={upi}</div>}
        {!form.upiId&&<div style={{marginTop:10,background:'rgba(255,179,71,.1)',border:'1px solid rgba(255,179,71,.3)',borderRadius:8,padding:'8px 12px',fontSize:12,color:'var(--yellow)'}}>⚠ Without UPI ID, others can't pay you via GPay/PhonePe</div>}
      </div>

      {/* Personal details */}
      <div className="card" style={{marginBottom:16}}>
        <div className="stitle">Personal Details</div>
        <form onSubmit={saveProfile} style={{display:'flex',flexDirection:'column',gap:14}}>
          <div className="g2">
            <div className="ig"><label>Full Name</label><input className="inp" value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))}/></div>
            <div className="ig"><label>Phone</label><input className="inp" value={form.phone} placeholder="9876543210" onChange={e=>setForm(f=>({...f,phone:e.target.value}))}/></div>
          </div>
          <div className="ig"><label>Place / City</label><input className="inp" value={form.place} placeholder="Chennai" onChange={e=>setForm(f=>({...f,place:e.target.value}))}/></div>
          <div className="ig"><label>Email (cannot change)</label><input className="inp" value={profile?.email||''} disabled style={{opacity:.5}}/></div>
          <button type="submit" className="btn bp" style={{alignSelf:'flex-start'}} disabled={saving}>{saving?'Saving...':'Save Changes'}</button>
        </form>
      </div>

      {/* Stats */}
      <div className="g3">
        {[{l:'⭐ Reward Points',v:profile?.rewardPoints||0,c:'var(--yellow)'},
          {l:'🔥 Zero Debt Streak',v:(profile?.zeroDebtStreak||0)+' days',c:'var(--green)'},
          {l:'📅 Member Since',v:profile?.createdAt?new Date(profile.createdAt).toLocaleDateString('en-IN',{month:'short',year:'numeric'}):'—',c:'var(--accent-b)'},
        ].map((s,i)=>(
          <div key={i} className="card" style={{textAlign:'center',padding:'16px 10px'}}>
            <div style={{fontSize:12,color:'var(--text-3)',marginBottom:5}}>{s.l}</div>
            <div style={{fontFamily:'var(--fd)',fontWeight:700,fontSize:20,color:s.c}}>{s.v}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
