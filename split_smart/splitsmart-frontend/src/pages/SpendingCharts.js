import React,{useState,useEffect}from 'react';
import{PieChart,Pie,Cell,BarChart,Bar,XAxis,YAxis,Tooltip,ResponsiveContainer,Legend}from 'recharts';
import{expenseAPI,groupAPI}from '../services/api';
import{useAuth}from '../context/AuthContext';

const CAT_COLOR={GENERAL:'#6c63ff',FOOD:'#ff6b6b',TRANSPORT:'#ffd93d',ENTERTAINMENT:'#ff9f43',
  SHOPPING:'#ee5a24',UTILITIES:'#00d2d3',MEDICAL:'#ff6b81',TRAVEL:'#a29bfe',
  RENT:'#fdcb6e',EDUCATION:'#6c5ce7',OTHER:'#55efc4'};
const CAT_EMOJI={GENERAL:'◎',FOOD:'🍽️',TRANSPORT:'🚗',ENTERTAINMENT:'🎮',SHOPPING:'🛍️',
  UTILITIES:'💡',MEDICAL:'🏥',TRAVEL:'✈️',RENT:'🏠',EDUCATION:'📚',OTHER:'📦'};

const CustomTooltip=({active,payload})=>{
  if(!active||!payload?.length)return null;
  return<div style={{background:'var(--bg-card)',border:'1px solid var(--border)',borderRadius:9,padding:'9px 13px',fontSize:13}}>
    <div style={{fontWeight:700,color:'var(--text-1)',marginBottom:3}}>{CAT_EMOJI[payload[0].name]||'◎'} {payload[0].name}</div>
    <div style={{color:'var(--accent-b)'}}>₹{Number(payload[0].value).toLocaleString()}</div>
    {payload[0].payload.percent&&<div style={{color:'var(--text-3)',fontSize:11}}>{payload[0].payload.percent}%</div>}
  </div>;
};

export default function SpendingCharts(){
  const{user}=useAuth();
  const[groups,setGroups]=useState([]);const[selGroup,setSelGroup]=useState('all');
  const[expenses,setExpenses]=useState([]);const[loading,setLoading]=useState(true);
  const[view,setView]=useState('pie');

  useEffect(()=>{groupAPI.getAll().then(g=>{const gs=Array.isArray(g)?g:[];setGroups(gs)})},[]);

  useEffect(()=>{loadExpenses()},[selGroup,groups]);

  const loadExpenses=async()=>{
    setLoading(true);
    try{
      let all=[];
      const gs=selGroup==='all'?groups:groups.filter(g=>String(g.id)===String(selGroup));
      for(const g of gs){const e=await expenseAPI.getByGroup(g.id);if(Array.isArray(e))all=[...all,...e]}
      setExpenses(all);
    }catch{}
    setLoading(false);
  };

  // Category breakdown
  const catMap={};
  expenses.forEach(e=>{
    const cat=e.category||'GENERAL';const amt=Number(e.amount||0);
    catMap[cat]=(catMap[cat]||0)+amt;
  });
  const total=Object.values(catMap).reduce((a,b)=>a+b,0);
  const catData=Object.entries(catMap).map(([name,value])=>({name,value:Math.round(value),percent:total>0?Math.round(value/total*100):0})).sort((a,b)=>b.value-a.value);

  // Monthly trend
  const monthMap={};
  expenses.forEach(e=>{
    if(!e.createdAt)return;
    const m=new Date(e.createdAt).toLocaleString('en-IN',{month:'short',year:'2-digit'});
    monthMap[m]=(monthMap[m]||0)+Number(e.amount||0);
  });
  const monthData=Object.entries(monthMap).map(([m,v])=>({month:m,amount:Math.round(v)})).slice(-6);

  return(
    <div className="pg-md" style={{maxWidth:1200,padding: '16px 80px 40px'}}>
      <div className="ph"><div><h1>Spending Charts</h1><p>Visual breakdown of your expenses</p></div></div>

      {/* Filters */}
      <div className="row gap2" style={{marginBottom:20,flexWrap:'wrap'}}>
        <div className="htabs">
          <button className={`htab${selGroup==='all'?' on':''}`} onClick={()=>setSelGroup('all')}>All Groups</button>
          {groups.map(g=><button key={g.id} className={`htab${String(selGroup)===String(g.id)?' on':''}`} onClick={()=>setSelGroup(g.id)}>{g.name}</button>)}
        </div>
        <div className="htabs">
          {[['pie','🥧 Pie'],['bar','📊 Bar'],['list','📋 List']].map(([v,l])=><button key={v} className={`htab${view===v?' on':''}`} onClick={()=>setView(v)}>{l}</button>)}
        </div>
      </div>

      {loading?<div className="skeleton" style={{height:320,borderRadius:16}}/>:expenses.length===0?
        <div className="card" style={{textAlign:'center',padding:'52px 20px'}}>
          <div style={{fontSize:44,marginBottom:10}}>📊</div>
          <h3 style={{fontFamily:'var(--fd)',fontWeight:700,color:'var(--text-1)',marginBottom:7}}>No expenses yet</h3>
          <p style={{color:'var(--text-3)',fontSize:13}}>Add expenses to see your spending charts</p>
        </div>:
        <>
          {/* Summary */}
          <div className="g3" style={{marginBottom:20}}>
            <div className="card" style={{textAlign:'center',padding:'14px 10px'}}>
              <div style={{fontSize:11,color:'var(--text-3)',marginBottom:5}}>Total Spent</div>
              <div style={{fontFamily:'var(--fd)',fontWeight:800,fontSize:20,color:'var(--accent-b)'}}>₹{total.toLocaleString()}</div>
            </div>
            <div className="card" style={{textAlign:'center',padding:'14px 10px'}}>
              <div style={{fontSize:11,color:'var(--text-3)',marginBottom:5}}>Transactions</div>
              <div style={{fontFamily:'var(--fd)',fontWeight:800,fontSize:20,color:'var(--text-1)'}}>{expenses.length}</div>
            </div>
            <div className="card" style={{textAlign:'center',padding:'14px 10px'}}>
              <div style={{fontSize:11,color:'var(--text-3)',marginBottom:5}}>Avg per Expense</div>
              <div style={{fontFamily:'var(--fd)',fontWeight:800,fontSize:20,color:'var(--green)'}}>₹{expenses.length?Math.round(total/expenses.length).toLocaleString():0}</div>
            </div>
          </div>

          {/* PIE CHART */}
          {view==='pie'&&catData.length>0&&(
            <div className="card" style={{marginBottom:18}}>
              <div className="stitle">By Category</div>
              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16,alignItems:'center'}}>
                <ResponsiveContainer width="100%" height={220}>
                  <PieChart><Pie data={catData} cx="50%" cy="50%" innerRadius={55} outerRadius={90} dataKey="value" paddingAngle={3}>
                    {catData.map((e,i)=><Cell key={i} fill={CAT_COLOR[e.name]||'#6c63ff'}/>)}
                  </Pie><Tooltip content={<CustomTooltip/>}/></PieChart>
                </ResponsiveContainer>
                <div style={{display:'flex',flexDirection:'column',gap:7}}>
                  {catData.slice(0,6).map((d,i)=>(
                    <div key={i} className="row gap2">
                      <div style={{width:10,height:10,borderRadius:3,background:CAT_COLOR[d.name]||'#6c63ff',flexShrink:0}}/>
                      <span style={{fontSize:12,color:'var(--text-2)',flex:1}}>{CAT_EMOJI[d.name]} {d.name}</span>
                      <span style={{fontSize:12,fontWeight:700,color:'var(--text-1)'}}>₹{d.value.toLocaleString()}</span>
                      <span style={{fontSize:11,color:'var(--text-3)',minWidth:28,textAlign:'right'}}>{d.percent}%</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* BAR CHART */}
          {view==='bar'&&(
            <div className="card" style={{marginBottom:18}}>
              <div className="stitle">Monthly Trend</div>
              {monthData.length<2?<p style={{color:'var(--text-3)',fontSize:13,padding:'20px 0'}}>Need at least 2 months of data</p>:
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={monthData} margin={{top:5,right:10,left:0,bottom:5}}>
                  <XAxis dataKey="month" tick={{fill:'var(--text-3)',fontSize:11}} axisLine={false} tickLine={false}/>
                  <YAxis tick={{fill:'var(--text-3)',fontSize:11}} axisLine={false} tickLine={false} tickFormatter={v=>`₹${(v/1000).toFixed(0)}k`}/>
                  <Tooltip formatter={v=>[`₹${Number(v).toLocaleString()}`,'Amount']} contentStyle={{background:'var(--bg-card)',border:'1px solid var(--border)',borderRadius:9,fontSize:12}}/>
                  <Bar dataKey="amount" fill="var(--accent)" radius={[6,6,0,0]}/>
                </BarChart>
              </ResponsiveContainer>}
            </div>
          )}

          {/* LIST */}
          {view==='list'&&(
            <div className="card">
              <div className="stitle">Category Breakdown</div>
              {catData.map((d,i)=>(
                <div key={i} style={{marginBottom:12}}>
                  <div className="row-sb" style={{marginBottom:4}}>
                    <span style={{fontSize:13,color:'var(--text-1)'}}>{CAT_EMOJI[d.name]} {d.name}</span>
                    <span style={{fontFamily:'var(--fd)',fontWeight:700,fontSize:14,color:CAT_COLOR[d.name]||'var(--accent-b)'}}>₹{d.value.toLocaleString()}</span>
                  </div>
                  <div style={{height:5,borderRadius:3,background:'var(--bg-secondary)',overflow:'hidden'}}>
                    <div style={{height:'100%',borderRadius:3,background:CAT_COLOR[d.name]||'var(--accent)',width:`${d.percent}%`,transition:'width .5s'}}/>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      }
    </div>
  );
}
