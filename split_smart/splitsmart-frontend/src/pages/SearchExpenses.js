import React,{useState,useEffect}from 'react';
import{expenseAPI,groupAPI}from '../services/api';
import{useNavigate}from 'react-router-dom';

const CE={GENERAL:'◎',FOOD:'🍽️',TRANSPORT:'🚗',ENTERTAINMENT:'🎮',SHOPPING:'🛍️',UTILITIES:'💡',MEDICAL:'🏥',TRAVEL:'✈️',RENT:'🏠',EDUCATION:'📚',OTHER:'📦'};

export default function SearchExpenses(){
  const[groups,setGroups]=useState([]);const[all,setAll]=useState([]);
  const[loading,setLoading]=useState(true);const[q,setQ]=useState('');
  const[catF,setCatF]=useState('all');const[sortF,setSortF]=useState('date');
  const navigate=useNavigate();

  useEffect(()=>{
    groupAPI.getAll().then(async gs=>{
      const list=Array.isArray(gs)?gs:[];setGroups(list);
      const arr=[];
      for(const g of list){const e=await expenseAPI.getByGroup(g.id);if(Array.isArray(e))e.forEach(x=>arr.push({...x,groupName:g.name,groupId:g.id}))}
      setAll(arr);setLoading(false);
    });
  },[]);

  const cats=[...new Set(all.map(e=>e.category).filter(Boolean))];

  const filtered=all.filter(e=>{
    if(catF!=='all'&&e.category!==catF)return false;
    if(!q)return true;
    const s=q.toLowerCase();
    return e.description?.toLowerCase().includes(s)||e.paidBy?.name?.toLowerCase().includes(s)||e.groupName?.toLowerCase().includes(s);
  }).sort((a,b)=>{
    if(sortF==='amount')return Number(b.amount||0)-Number(a.amount||0);
    return new Date(b.createdAt||0)-new Date(a.createdAt||0);
  });

  const total=filtered.reduce((s,e)=>s+Number(e.amount||0),0);

  return(
    <div className="pg-md" style={{maxWidth: 1200,padding: '16px 80px 40px'}}>
      <div className="ph"><div><h1>🔍 Search Expenses</h1><p>Find expenses across all groups</p></div></div>

      <div style={{display:'flex',gap:10,marginBottom:16,flexWrap:'wrap'}}>
        <input className="inp" style={{flex:'1 1 220px'}} placeholder="Search description, person, group..." value={q} onChange={e=>setQ(e.target.value)} autoFocus/>
        <select className="inp" style={{width:140,flex:'0 0 auto'}} value={catF} onChange={e=>setCatF(e.target.value)}>
          <option value="all">All categories</option>
          {cats.map(c=><option key={c} value={c}>{CE[c]} {c}</option>)}
        </select>
        <select className="inp" style={{width:120,flex:'0 0 auto'}} value={sortF} onChange={e=>setSortF(e.target.value)}>
          <option value="date">Latest first</option>
          <option value="amount">Highest first</option>
        </select>
      </div>

      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:14,flexWrap:'wrap',gap:8}}>
        <span style={{fontSize:13,color:'var(--t3)'}}>{loading?'Loading...': `${filtered.length} result${filtered.length!==1?'s':''}`}{q&&` for "${q}"`}</span>
        <span style={{fontFamily:'var(--fd)',fontWeight:700,fontSize:14,color:'var(--ab)'}}>Total: ₹{total.toLocaleString()}</span>
      </div>

      {loading?[1,2,3,4].map(i=><div key={i} className="skeleton" style={{height:72,borderRadius:12,marginBottom:9}}/>):
       filtered.length===0?<div style={{display:'flex',flexDirection:'column',alignItems:'center',padding:'52px 0',gap:8,textAlign:'center'}}>
        <div style={{fontSize:44}}>🔍</div>
        <h3 style={{fontFamily:'var(--fd)',fontWeight:700,color:'var(--t1)'}}>No results</h3>
        <p style={{color:'var(--t3)',fontSize:13}}>{all.length===0?'Add expenses in groups first':'Try a different search'}</p>
       </div>:
       filtered.map((e,i)=>(
        <div key={e.id||i} className="card" style={{display:'flex',alignItems:'center',gap:12,padding:'12px 15px',marginBottom:8,cursor:'pointer',flexWrap:'wrap'}}
          onClick={()=>navigate(`/groups/${e.groupId}`)}>
          <div style={{width:38,height:38,borderRadius:10,background:'var(--bg2)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:18,flexShrink:0}}>{CE[e.category]||'◎'}</div>
          <div style={{flex:'1 1 160px',minWidth:0}}>
            <div style={{fontWeight:600,fontSize:13,color:'var(--t1)',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{e.description}</div>
            <div style={{fontSize:11,color:'var(--t3)',display:'flex',gap:6,flexWrap:'wrap'}}>
              <span style={{background:'var(--ad)',color:'var(--ab)',padding:'1px 6px',borderRadius:5,fontWeight:600}}>{e.groupName}</span>
              <span>Paid by {e.paidBy?.name||'?'}</span>
              <span>{e.createdAt?new Date(e.createdAt).toLocaleDateString('en-IN'):''}</span>
            </div>
          </div>
          <div style={{textAlign:'right',flexShrink:0}}>
            <div style={{fontFamily:'var(--fd)',fontWeight:700,fontSize:16,color:'var(--t1)'}}>₹{Number(e.amount||0).toLocaleString()}</div>
            {e.yourShare!=null&&<div style={{fontSize:11,color:'var(--t3)'}}>Your share: ₹{Number(e.yourShare).toLocaleString()}</div>}
          </div>
        </div>
      ))}
    </div>
  );
}
