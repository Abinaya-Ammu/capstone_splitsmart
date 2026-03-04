import React,{useState,useEffect}from 'react';
import{useNavigate}from 'react-router-dom';
import{groupAPI,errMsg}from '../services/api';
import toast from 'react-hot-toast';

const TM={GENERAL:{e:'◎',l:'General'},TRIP:{e:'✈️',l:'Trip'},HOME:{e:'🏠',l:'Home'},FOOD:{e:'🍽️',l:'Food'},WORK:{e:'💼',l:'Work'},OTHER:{e:'📦',l:'Other'}};

export default function Groups(){
  const[groups,setGroups]=useState([]);const[loading,setLoading]=useState(true);
  const[show,setShow]=useState(false);const[creating,setCreating]=useState(false);
  const[form,setForm]=useState({name:'',description:'',type:'GENERAL'});const[err,setErr]=useState('');
  const navigate=useNavigate();

  useEffect(()=>{load()},[]);
  const load=async()=>{setLoading(true);const d=await groupAPI.getAll();setGroups(Array.isArray(d)?d:[]);setLoading(false)};

  const submit=async(e)=>{
    e.preventDefault();if(!form.name.trim()){setErr('Group name is required');return}
    setCreating(true);setErr('');
    try{await groupAPI.create({name:form.name.trim(),description:form.description.trim()||null,type:form.type,icon:TM[form.type]?.e||'◎',themeColor:'#6c63ff'});
      toast.success('Group created!');setShow(false);load();
    }catch(ex){setErr(errMsg(ex))}finally{setCreating(false)}
  };

  return(
    <div className="pg" style={{maxWidth: 1200 ,padding: '16px 80px 40px'}}>
      <div className="ph">
        <div><h1>Groups</h1><p>{groups.length} group{groups.length!==1?'s':''}</p></div>
        <button className="btn bp" onClick={()=>{setShow(true);setForm({name:'',description:'',type:'GENERAL'});setErr('')}}>+ Create Group</button>
      </div>

      {loading?<div className="ga">{[1,2,3,4].map(i=><div key={i} className="skeleton" style={{height:160,borderRadius:16}}/>)}</div>:
       groups.length===0?<div className="card" style={{textAlign:'center',padding:'52px 20px'}}>
        <div style={{fontSize:48,marginBottom:10}}>◈</div>
        <h3 style={{fontFamily:'var(--fd)',fontWeight:700,fontSize:18,color:'var(--text-1)',marginBottom:7}}>No groups yet</h3>
        <p style={{color:'var(--text-3)',fontSize:13,marginBottom:18}}>Create a group to start splitting expenses</p>
        <button className="btn bp" onClick={()=>setShow(true)}>+ Create First Group</button>
       </div>:
       <div className="ga">
        {groups.map(g=>(
          <div key={g.id} className="card" style={{cursor:'pointer',display:'flex',flexDirection:'column',gap:7}} onClick={()=>navigate(`/groups/${g.id}`)}>
            <div className="row-sb"><span style={{fontSize:26}}>{TM[g.type]?.e||'◎'}</span><span className="badge b-acc">{g.type||'GENERAL'}</span></div>
            <div style={{fontFamily:'var(--fd)',fontWeight:700,fontSize:15,color:'var(--text-1)'}}>{g.name}</div>
            <div style={{fontSize:12,color:'var(--text-3)',flex:1}}>{g.description||'No description'}</div>
            {g.createdByName&&<div style={{fontSize:11,color:'var(--text-3)'}}>✦ <b>{g.createdByName}</b></div>}
            <div className="row-sb" style={{marginTop:4}}>
              <span style={{fontSize:12,color:'var(--text-2)'}}>👥 {g.memberCount||1}</span>
              <span style={{fontSize:10,color:'var(--text-3)',fontFamily:'monospace',background:'var(--bg-secondary)',padding:'2px 7px',borderRadius:5}}>#{g.inviteCode}</span>
            </div>
          </div>
        ))}
       </div>}

      {show&&<div className="ov" onClick={()=>setShow(false)}>
        <div className="mo" onClick={e=>e.stopPropagation()}>
          <div className="mo-title">Create Group</div>
          <form onSubmit={submit} style={{display:'flex',flexDirection:'column',gap:14}}>
            <div className="ig"><label>Group Name *</label><input className="inp" value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))} placeholder="e.g. Goa Trip"/></div>
            <div className="ig"><label>Description</label><input className="inp" value={form.description} onChange={e=>setForm(f=>({...f,description:e.target.value}))} placeholder="Optional"/></div>
            <div className="ig"><label>Type</label>
              <div className="g3" style={{gap:8}}>
                {Object.entries(TM).map(([k,v])=>(
                  <button key={k} type="button" onClick={()=>setForm(f=>({...f,type:k}))}
                    style={{padding:'9px 4px',borderRadius:10,border:`2px solid ${form.type===k?'var(--accent)':'var(--border)'}`,background:form.type===k?'var(--accent-dim)':'var(--bg-secondary)',cursor:'pointer',display:'flex',flexDirection:'column',alignItems:'center',gap:3}}>
                    <span style={{fontSize:18}}>{v.e}</span>
                    <span style={{fontSize:11,color:form.type===k?'var(--accent-b)':'var(--text-2)',fontWeight:600,fontFamily:'var(--fb)'}}>{v.l}</span>
                  </button>
                ))}
              </div>
            </div>
            {err&&<p style={{color:'var(--red)',fontSize:13}}>{err}</p>}
            <div className="row gap2" style={{justifyContent:'flex-end'}}>
              <button type="button" className="btn bg" onClick={()=>setShow(false)}>Cancel</button>
              <button type="submit" className="btn bp" disabled={creating}>{creating?'Creating...':'Create'}</button>
            </div>
          </form>
        </div>
      </div>}
    </div>
  );
}
