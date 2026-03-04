import React,{useState,useEffect} from 'react';
import{useNavigate}from 'react-router-dom';
import{dashboardAPI,groupAPI,settlementAPI,expenseAPI}from '../services/api';
import{useAuth}from '../context/AuthContext';

export default function Dashboard(){
  const{user}=useAuth();const navigate=useNavigate();
  const[dash,setDash]=useState({});const[groups,setGroups]=useState([]);
  const[pending,setPending]=useState([]);const[recent,setRecent]=useState([]);
  const[loading,setLoading]=useState(true);

  useEffect(()=>{load()},[]);
  const load=async()=>{
    setLoading(true);
    const[d,g,p]=await Promise.all([dashboardAPI.get(),groupAPI.getAll(),settlementAPI.getPending()]);
    setDash(d||{});const grps=Array.isArray(g)?g:[];setGroups(grps);
    setPending(Array.isArray(p)?p.slice(0,4):[]);
    if(grps.length>0){const e=await expenseAPI.getByGroup(grps[0].id);setRecent(Array.isArray(e)?e.slice(0,5):[])}
    setLoading(false);
  };

  const STATS=[
    {l:'You Owe',v:`₹${Number(dash.totalYouOwe||0).toLocaleString()}`,c:'var(--red)',i:'↑'},
    {l:'Owed to You',v:`₹${Number(dash.totalYouGet||0).toLocaleString()}`,c:'var(--green)',i:'↓'},
    {l:'Groups',v:loading?'—':String(dash.activeGroups||groups.length||0),c:'var(--accent-b)',i:'◈'},
    {l:'Points',v:String(dash.rewardPoints||user?.rewardPoints||0),c:'var(--yellow)',i:'⭐'},
  ];

  return(
    <div className="pg" style={{padding: '16px 80px 40px'}}>
      <div className="ph">
        <div><h1>Hey, {user?.name?.split(' ')[0]||'there'} 👋</h1><p>Your spending overview</p></div>
        <button className="btn bp" onClick={()=>navigate('/groups')}>+ New Group</button>
      </div>

      <div className="g4" style={{marginBottom:20}}>
        {STATS.map((s,i)=>(
          <div key={i} className="card" style={{textAlign:'center',padding:'16px 10px'}}>
            <div style={{fontSize:20,marginBottom:5}}>{s.i}</div>
            <div style={{fontFamily:'var(--fd)',fontWeight:800,fontSize:20,color:s.c,marginBottom:2}}>{loading?'—':s.v}</div>
            <div style={{fontSize:11,color:'var(--text-3)'}}>{s.l}</div>
          </div>
        ))}
      </div>

      {/* Quick access feature row */}
      <div style={{display:'flex',gap:10,marginBottom:20,flexWrap:'wrap'}}>
        {[
          {icon:'🔍', label:'Search Expenses', to:'/search'},
          {icon:'📊', label:'Spending Charts', to:'/charts'},
          {icon:'🔁', label:'Recurring',       to:'/recurring'},
          {icon:'💬', label:'Group Chat',      to:groups[0]?`/chat/${groups[0].id}`:'/groups'},
        ].map(f=>(
          <button key={f.to} onClick={()=>navigate(f.to)}
            style={{display:'flex',alignItems:'center',gap:7,padding:'8px 14px',borderRadius:10,
              border:'1px solid var(--border)',background:'var(--bg-secondary)',color:'var(--text-secondary)',
              cursor:'pointer',fontSize:13,fontWeight:500,fontFamily:'var(--fb)',transition:'all .15s'}}
            onMouseEnter={e=>e.currentTarget.style.borderColor='var(--accent)'}
            onMouseLeave={e=>e.currentTarget.style.borderColor='var(--border)'}>
            <span style={{fontSize:16}}>{f.icon}</span>{f.label}
          </button>
        ))}
      </div>

      <div className="dash-grid">
        <div className="card">
          <div className="row-sb" style={{marginBottom:14}}>
            <span className="stitle" style={{marginBottom:0}}>My Groups</span>
            <button className="btn bg btn-sm" onClick={()=>navigate('/groups')}>All</button>
          </div>
          {loading?[1,2,3].map(i=><div key={i} className="skeleton" style={{height:44,borderRadius:9,marginBottom:7}}/>):
           groups.length===0?<div style={{textAlign:'center',padding:'18px 0',color:'var(--text-3)',fontSize:13}}>No groups yet.<br/><button className="btn bp btn-sm" style={{marginTop:10}} onClick={()=>navigate('/groups')}>Create one</button></div>:
           groups.slice(0,5).map(g=>(
            <div key={g.id} onClick={()=>navigate(`/groups/${g.id}`)}
              style={{display:'flex',alignItems:'center',gap:10,padding:'9px 11px',borderRadius:9,background:'var(--bg-secondary)',marginBottom:7,cursor:'pointer'}}>
              <span style={{fontSize:18}}>{g.groupIcon||'◎'}</span>
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontWeight:600,fontSize:13,color:'var(--text-1)',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{g.name}</div>
                <div style={{fontSize:11,color:'var(--text-3)'}}>👥 {g.memberCount||1}</div>
              </div>
            </div>
          ))}
        </div>

        <div className="card">
          <div className="row-sb" style={{marginBottom:14}}>
            <span className="stitle" style={{marginBottom:0}}>Pending Payments</span>
            <button className="btn bg btn-sm" onClick={()=>navigate('/settlements')}>All</button>
          </div>
          {loading?[1,2].map(i=><div key={i} className="skeleton" style={{height:56,borderRadius:9,marginBottom:7}}/>):
           pending.length===0?<div style={{textAlign:'center',padding:'18px 0'}}><div style={{fontSize:28,marginBottom:6}}>🎉</div><p style={{color:'var(--text-3)',fontSize:13}}>All settled!</p></div>:
           pending.map((s,i)=>(
            <div key={s.id||i} style={{padding:'9px 11px',borderRadius:9,background:'var(--bg-secondary)',marginBottom:7}}>
              <div className="row-sb" style={{marginBottom:5}}>
                <span style={{fontSize:12,color:'var(--text-2)'}}><b style={{color:'var(--red)'}}>{s.fromUser?.name}</b> → <b style={{color:'var(--green)'}}>{s.toUser?.name}</b></span>
                <span style={{fontFamily:'var(--fd)',fontWeight:700,color:'var(--red)',fontSize:13}}>₹{Number(s.amount||0).toLocaleString()}</span>
              </div>
              <div className="row gap1">
                {s.googlePayLink&&<button className="btn btn-xs" style={{background:'#1a73e8',color:'#fff',border:'none'}} onClick={()=>window.location.href=s.googlePayLink}>GPay</button>}
                {s.phonePeLink&&<button className="btn btn-xs" style={{background:'#5f259f',color:'#fff',border:'none'}} onClick={()=>window.location.href=s.phonePeLink}>PhonePe</button>}
              </div>
            </div>
          ))}
        </div>
      </div>

      {recent.length>0&&(
        <div className="card" style={{marginTop:18}}>
          <div className="stitle">Recent Expenses</div>
          {recent.map((e,i)=>(
            <div key={e.id||i} style={{display:'flex',alignItems:'center',gap:11,padding:'9px 0',borderBottom:'1px solid var(--border)'}}>
              <div style={{width:34,height:34,borderRadius:9,background:'var(--accent-dim)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:15,flexShrink:0}}>💰</div>
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontSize:13,fontWeight:600,color:'var(--text-1)',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{e.description}</div>
                <div style={{fontSize:11,color:'var(--text-3)'}}>Paid by {e.paidBy?.name||'?'}</div>
              </div>
              <div style={{fontFamily:'var(--fd)',fontWeight:700,fontSize:14,color:'var(--text-1)',flexShrink:0}}>₹{Number(e.amount||0).toLocaleString()}</div>
            </div>
          ))}
        </div>
      )}

      {!loading&&groups.length===0&&(
        <div className="card" style={{textAlign:'center',padding:'44px 20px',marginTop:18}}>
          <div style={{fontSize:48,marginBottom:14}}>◈</div>
          <h2 style={{fontFamily:'var(--fd)',fontWeight:700,fontSize:20,color:'var(--text-1)',marginBottom:7}}>Welcome to SplitSmart!</h2>
          <p style={{color:'var(--text-3)',fontSize:13,marginBottom:20}}>Create your first group and start splitting expenses.</p>
          <button className="btn bp" onClick={()=>navigate('/groups')}>Create First Group →</button>
        </div>
      )}
    </div>
  );
}
