import React,{useState,useEffect}from 'react';
import{groupAPI}from '../services/api';
import{useAuth}from '../context/AuthContext';
import axios from 'axios';
import toast from 'react-hot-toast';

const API='http://localhost:8080/api';
const tok=()=>localStorage.getItem('token');
const hdr=()=>({headers:{Authorization:`Bearer ${tok()}`}});
const FREQ=['DAILY','WEEKLY','MONTHLY','YEARLY'];
const CE={GENERAL:'◎',FOOD:'🍽️',TRANSPORT:'🚗',ENTERTAINMENT:'🎮',SHOPPING:'🛍️',UTILITIES:'💡',MEDICAL:'🏥',TRAVEL:'✈️',RENT:'🏠',OTHER:'📦'};
const FI={DAILY:'📅',WEEKLY:'📆',MONTHLY:'🗓️',YEARLY:'📊'};

export default function RecurringExpenses(){
  const{user}=useAuth();
  const[recur,setRecur]=useState([]);const[groups,setGroups]=useState([]);
  const[show,setShow]=useState(false);const[loading,setLoading]=useState(true);
  const[form,setForm]=useState({groupId:'',description:'',amount:'',category:'GENERAL',splitType:'EQUAL',frequency:'MONTHLY',startDate:new Date().toISOString().split('T')[0],endDate:''});

  useEffect(()=>{
    Promise.all([
      axios.get(`${API}/recurring/my`,hdr()).then(r=>r.data?.data||[]).catch(()=>[]),
      groupAPI.getAll()
    ]).then(([r,g])=>{setRecur(Array.isArray(r)?r:[]);setGroups(Array.isArray(g)?g:[]);setLoading(false)});
  },[]);

  const submit=async(e)=>{
    e.preventDefault();
    if(!form.groupId){toast.error('Select a group');return}
    try{
      const r=await axios.post(`${API}/recurring`,{...form,amount:String(form.amount)},hdr());
      toast.success('Recurring expense created!');
      setRecur(p=>[...(r.data?.data?[r.data.data]:[]),...p]);
      setShow(false);setForm(f=>({...f,description:'',amount:''}));
    }catch(e){toast.error(e.response?.data?.message||'Failed')}
  };

  const remove=async(id)=>{
    try{await axios.delete(`${API}/recurring/${id}`,hdr());setRecur(p=>p.filter(r=>r.id!==id));toast.success('Removed')}
    catch{toast.error('Failed to remove')}
  };

  const nextDate=r=>{
    if(!r.nextDueDate)return'—';
    const d=new Date(r.nextDueDate);const diff=Math.ceil((d-new Date())/86400000);
    if(diff<0)return<span style={{color:'var(--err)'}}>Overdue</span>;
    if(diff===0)return<span style={{color:'var(--warn)'}}>Today!</span>;
    if(diff<=3)return<span style={{color:'var(--warn)'}}>{diff}d left</span>;
    return<span>{d.toLocaleDateString('en-IN',{day:'numeric',month:'short'})}</span>;
  };

  return(
    <div className="pg-md" style={{maxWidth:1200 ,padding: '16px 80px 40px'}}>
      <div className="ph">
        <div><h1>🔁 Recurring</h1><p>Auto-split regular expenses</p></div>
        <button className="btn bp" onClick={()=>setShow(true)}>+ New Recurring</button>
      </div>

      {loading?<div className="skeleton" style={{height:200,borderRadius:14}}/>:
       recur.length===0&&!show?<div className="card" style={{textAlign:'center',padding:'52px 20px'}}>
        <div style={{fontSize:48,marginBottom:10}}>🔁</div>
        <h3 style={{fontFamily:'var(--fd)',fontWeight:700,fontSize:18,color:'var(--t1)',marginBottom:7}}>No recurring expenses</h3>
        <p style={{color:'var(--t3)',fontSize:13,marginBottom:18}}>Set up rent, subscriptions, utilities to auto-split every month</p>
        <button className="btn bp" onClick={()=>setShow(true)}>+ Create Recurring</button>
       </div>:
       <div style={{display:'flex',flexDirection:'column',gap:10}}>
         {recur.map(r=>(
           <div key={r.id} className="card" style={{display:'flex',alignItems:'center',gap:12,flexWrap:'wrap',padding:'14px 16px'}}>
             <div style={{width:40,height:40,borderRadius:10,background:'var(--bg2)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:18,flexShrink:0}}>{CE[r.category]||'◎'}</div>
             <div style={{flex:'1 1 160px',minWidth:0}}>
               <div style={{fontWeight:600,fontSize:14,color:'var(--t1)',marginBottom:3}}>{r.description}</div>
               <div style={{fontSize:11,color:'var(--t3)',display:'flex',gap:6,flexWrap:'wrap'}}>
                 <span style={{background:'var(--ad)',color:'var(--ab)',padding:'1px 6px',borderRadius:5,fontWeight:600}}>{r.groupName}</span>
                 <span>{FI[r.frequency]} {r.frequency.toLowerCase()}</span>
               </div>
             </div>
             <div style={{textAlign:'right',flexShrink:0}}>
               <div style={{fontFamily:'var(--fd)',fontWeight:700,fontSize:16,color:'var(--t1)',marginBottom:2}}>₹{Number(r.amount).toLocaleString()}</div>
               <div style={{fontSize:11,color:'var(--t3)'}}>Next: {nextDate(r)}</div>
             </div>
             <button className="btn bd btn-sm" onClick={()=>remove(r.id)}>Remove</button>
           </div>
         ))}
       </div>}

      {show&&<div className="ov" onClick={()=>setShow(false)}>
        <div className="mo" onClick={e=>e.stopPropagation()}>
          <div className="mo-t">New Recurring Expense</div>
          <form onSubmit={submit} style={{display:'flex',flexDirection:'column',gap:13}}>
            <div className="ig"><label>Group *</label>
              <select className="inp" value={form.groupId} onChange={e=>setForm(f=>({...f,groupId:e.target.value}))} required>
                <option value="">Select group...</option>
                {groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </div>
            <div className="g2">
              <div className="ig"><label>Description *</label><input className="inp" placeholder="Rent, Netflix..." value={form.description} onChange={e=>setForm(f=>({...f,description:e.target.value}))} required/></div>
              <div className="ig"><label>Amount (₹) *</label><input className="inp" type="number" min="1" value={form.amount} onChange={e=>setForm(f=>({...f,amount:e.target.value}))} required/></div>
            </div>
            <div className="ig"><label>Frequency</label>
              <div style={{display:'flex',gap:7,flexWrap:'wrap'}}>
                {FREQ.map(f=><button key={f} type="button"
                  style={{padding:'7px 14px',borderRadius:9,border:`1px solid ${form.frequency===f?'var(--ac)':'var(--b1)'}`,background:form.frequency===f?'var(--ad)':'var(--bg2)',color:form.frequency===f?'var(--ab)':'var(--t2)',cursor:'pointer',fontSize:12,fontWeight:600,fontFamily:'var(--fb)'}}
                  onClick={()=>setForm(fv=>({...fv,frequency:f}))}>{FI[f]} {f}</button>)}
              </div>
            </div>
            <div className="g2">
              <div className="ig"><label>Start Date *</label><input className="inp" type="date" value={form.startDate} onChange={e=>setForm(f=>({...f,startDate:e.target.value}))} required/></div>
              <div className="ig"><label>End Date (optional)</label><input className="inp" type="date" value={form.endDate} onChange={e=>setForm(f=>({...f,endDate:e.target.value}))}/></div>
            </div>
            <div className="row gap2" style={{justifyContent:'flex-end'}}>
              <button type="button" className="btn bg" onClick={()=>setShow(false)}>Cancel</button>
              <button type="submit" className="btn bp">Create</button>
            </div>
          </form>
        </div>
      </div>}
    </div>
  );
}
