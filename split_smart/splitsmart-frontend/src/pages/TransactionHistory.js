import React,{useState,useEffect}from 'react';
import{settlementAPI}from '../services/api';
import{useAuth}from '../context/AuthContext';

export default function TransactionHistory(){
  const{user}=useAuth();
  const[txns,setTxns]=useState([]);const[loading,setLoading]=useState(true);
  const[filter,setFilter]=useState('all');const[search,setSearch]=useState('');

  useEffect(()=>{settlementAPI.getHistory().then(d=>{setTxns(Array.isArray(d)?d:[]);setLoading(false)})},[]);

  const isSent=t=>t.fromUser?.id===user?.id||t.fromUser?.email===user?.email;
  const filtered=txns.filter(t=>{
    if(filter==='sent'&&!isSent(t))return false;
    if(filter==='received'&&isSent(t))return false;
    if(search){const q=search.toLowerCase();return t.fromUser?.name?.toLowerCase().includes(q)||t.toUser?.name?.toLowerCase().includes(q)||t.transactionId?.toLowerCase().includes(q)}
    return true;
  });

  const sent=txns.filter(t=>isSent(t)).reduce((s,t)=>s+Number(t.amount||0),0);
  const rcvd=txns.filter(t=>!isSent(t)).reduce((s,t)=>s+Number(t.amount||0),0);

  const grouped=filtered.reduce((a,t)=>{
    const k=t.createdAt?new Date(t.createdAt).toLocaleString('en-IN',{month:'long',year:'numeric'}):'Unknown';
    if(!a[k])a[k]=[];a[k].push(t);return a;
  },{});

  return(
    <div className="pg-sm" style={{maxWidth: 1200,padding: '16px 80px 40px'}}>
      <div className="ph"><div><h1>History</h1><p>{txns.length} completed payments</p></div></div>

      <div className="g3" style={{marginBottom:20}}>
        {[{l:'💸 Sent',v:sent,c:'var(--red)'},{l:'💰 Received',v:rcvd,c:'var(--green)'},{l:'📊 Net',v:rcvd-sent,c:rcvd-sent>=0?'var(--green)':'var(--red)'}].map((s,i)=>(
          <div key={i} className="card" style={{textAlign:'center',padding:'14px 10px'}}>
            <div style={{fontSize:12,color:'var(--text-3)',marginBottom:5}}>{s.l}</div>
            <div style={{fontFamily:'var(--fd)',fontWeight:800,fontSize:18,color:s.c}}>{s.v>=0?'':'-'}₹{Math.abs(s.v).toLocaleString()}</div>
          </div>
        ))}
      </div>

      <div className="row gap2" style={{marginBottom:18,flexWrap:'wrap'}}>
        <input className="inp" style={{flex:'1 1 180px'}} placeholder="Search by name or TXN ID..." value={search} onChange={e=>setSearch(e.target.value)}/>
        <div className="htabs" style={{flexShrink:0}}>
          {[['all','All'],['sent','Sent'],['received','Received']].map(([v,l])=><button key={v} className={`htab${filter===v?' on':''}`} onClick={()=>setFilter(v)}>{l}</button>)}
        </div>
      </div>

      {loading?[1,2,3,4].map(i=><div key={i} className="skeleton" style={{height:66,borderRadius:11,marginBottom:9}}/>):
       filtered.length===0?<div style={{display:'flex',flexDirection:'column',alignItems:'center',padding:'52px 0',textAlign:'center',gap:8}}>
        <div style={{fontSize:44}}>📭</div>
        <h3 style={{fontFamily:'var(--fd)',fontWeight:700,color:'var(--text-1)'}}>{txns.length===0?'No transactions yet':'No results'}</h3>
        <p style={{color:'var(--text-3)',fontSize:13}}>{txns.length===0?'Completed settlements appear here.':'Try different search/filter.'}</p>
       </div>:
       Object.entries(grouped).map(([month,items])=>(
        <div key={month} style={{marginBottom:24}}>
          <div style={{fontSize:11,fontWeight:700,color:'var(--text-3)',letterSpacing:'.8px',textTransform:'uppercase',marginBottom:9}}>{month} · {items.length}</div>
          {items.map((t,i)=>{
            const sent=isSent(t);
            return(
              <div key={t.id||i} className="card" style={{display:'flex',alignItems:'center',gap:12,padding:'12px 15px',marginBottom:7}}>
                <div style={{width:36,height:36,borderRadius:10,background:sent?'rgba(255,107,107,.1)':'rgba(0,212,170,.1)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:16,flexShrink:0}}>{sent?'↑':'↓'}</div>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontSize:13,color:'var(--text-1)',fontWeight:500,marginBottom:3}}>
                    {sent?<>You paid <b style={{color:'var(--green)'}}>{t.toUser?.name}</b></>:<><b style={{color:'var(--accent-b)'}}>{t.fromUser?.name}</b> paid you</>}
                  </div>
                  <div className="row gap2" style={{fontSize:11,color:'var(--text-3)'}}>
                    <span>{t.paymentMethod?.replace('_',' ')||'Payment'}</span>
                    {t.transactionId&&<span style={{fontFamily:'monospace',background:'var(--bg-secondary)',padding:'1px 5px',borderRadius:4}}>#{t.transactionId}</span>}
                  </div>
                </div>
                <div style={{textAlign:'right',flexShrink:0}}>
                  <div style={{fontFamily:'var(--fd)',fontWeight:700,fontSize:16,color:sent?'var(--red)':'var(--green)',marginBottom:2}}>{sent?'−':'+'}₹{Number(t.amount||0).toLocaleString()}</div>
                  <div style={{fontSize:10,color:'var(--text-3)'}}>{t.createdAt?new Date(t.createdAt).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):''}</div>
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
