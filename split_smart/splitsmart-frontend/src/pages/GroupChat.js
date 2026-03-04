import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { groupAPI, chatAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';

export default function GroupChat() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [group,   setGroup]   = useState(null);
  const [msgs,    setMsgs]    = useState([]);
  const [text,    setText]    = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const endRef   = useRef(null);
  const pollRef  = useRef(null);

  useEffect(() => {
    groupAPI.getById(id).then(g => setGroup(g)).catch(() => {});
    load();
    pollRef.current = setInterval(load, 4000);
    return () => clearInterval(pollRef.current);
  }, [id]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [msgs]);

  const load = async () => {
    const data = await chatAPI.getMessages(id);
    if (Array.isArray(data)) {
      setMsgs(data);
      setLoading(false);
    }
  };

  const send = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setSending(true);
    try {
      const result = await chatAPI.send(id, text.trim());
      if (result) {
        setText('');
        await load(); // reload messages immediately
      } else {
        toast.error('Failed to send');
      }
    } catch (err) {
      toast.error('Failed to send: ' + (err?.message || 'Unknown error'));
    } finally {
      setSending(false);
    }
  };

  const isMe = m => String(m.senderId) === String(user?.id);

  const fmt = t => {
    if (!t) return '';
    const d = new Date(t);
    const now = new Date();
    if (d.toDateString() === now.toDateString())
      return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) + ' ' +
           d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  };

  // Group consecutive messages from same sender within 2 min
  const grouped = msgs.reduce((acc, m, i) => {
    const prev = msgs[i - 1];
    if (prev && prev.senderId === m.senderId &&
        new Date(m.createdAt) - new Date(prev.createdAt) < 120000) {
      acc[acc.length - 1].push(m);
    } else {
      acc.push([m]);
    }
    return acc;
  }, []);

  return (
    <div style={S.page}>
      {/* Header */}
      <div style={S.header}>
        <button style={S.back} onClick={() => navigate(`/groups/${id}`)}>←</button>
        <div style={S.groupAvatar}>💬</div>
        <div>
          <div style={S.groupName}>{group?.name || 'Group Chat'}</div>
          <div style={S.groupSub}>{group?.memberCount || ''} members · updates every 4s</div>
        </div>
      </div>

      {/* Messages */}
      <div style={S.messages}>
        {loading ? (
          <div style={S.center}>
            <div style={{ width: 28, height: 28, border: '3px solid var(--border)', borderTop: '3px solid var(--accent)', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
          </div>
        ) : msgs.length === 0 ? (
          <div style={S.empty}>
            <div style={{ fontSize: 48, marginBottom: 10 }}>💬</div>
            <h3 style={{ fontFamily: 'var(--fd)', fontWeight: 700, color: 'var(--t1)', marginBottom: 6 }}>No messages yet</h3>
            <p style={{ color: 'var(--t3)', fontSize: 13 }}>Be the first to say something!</p>
          </div>
        ) : (
          grouped.map((grp, gi) => {
            const me = isMe(grp[0]);
            return (
              <div key={gi} style={{ display: 'flex', flexDirection: 'column', alignItems: me ? 'flex-end' : 'flex-start', gap: 2, marginBottom: 6 }}>
                {!me && (
                  <span style={S.senderName}>{grp[0].senderName}</span>
                )}
                {grp.map((m, mi) => (
                  <div key={m.id} style={{
                    ...S.bubble,
                    background:    me ? 'var(--accent)' : 'var(--bg-card)',
                    border:        me ? 'none' : '1px solid var(--border)',
                    color:         me ? '#fff' : 'var(--t1)',
                    borderRadius:  me ? '18px 18px 4px 18px' : '18px 18px 18px 4px',
                    alignSelf:     me ? 'flex-end' : 'flex-start',
                  }}>
                    {m.message}
                    {mi === grp.length - 1 && (
                      <div style={{ fontSize: 9, opacity: 0.6, marginTop: 3, textAlign: me ? 'right' : 'left' }}>
                        {fmt(m.createdAt)}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {/* Input */}
      <form onSubmit={send} style={S.inputRow}>
        <input
          className="inp"
          style={{ flex: 1, borderRadius: 24, background: 'var(--bg-secondary)' }}
          placeholder="Type a message..."
          value={text}
          onChange={e => setText(e.target.value)}
          autoComplete="off"
          disabled={sending}
        />
        <button
          type="submit"
          className="btn bp"
          style={{ borderRadius: 24, flexShrink: 0, minWidth: 72 }}
          disabled={sending || !text.trim()}>
          {sending ? '...' : 'Send'}
        </button>
      </form>
    </div>
  );
}

const S = {
  page:       { display: 'flex', flexDirection: 'column', height: '100vh', maxWidth: 720, margin: '0 auto', background: 'var(--bg-primary)' },
  header:     { display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', background: 'var(--bg-card)', borderBottom: '1px solid var(--border)', flexShrink: 0 },
  back:       { background: 'none', border: 'none', color: 'var(--t2)', cursor: 'pointer', fontSize: 20, padding: '4px 8px', borderRadius: 8 },
  groupAvatar:{ width: 38, height: 38, borderRadius: 10, background: 'var(--accent-dim)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flexShrink: 0 },
  groupName:  { fontFamily: 'var(--fd)', fontWeight: 700, fontSize: 15, color: 'var(--t1)' },
  groupSub:   { fontSize: 11, color: 'var(--t3)', marginTop: 1 },
  messages:   { flex: 1, overflowY: 'auto', padding: '16px 14px', display: 'flex', flexDirection: 'column', gap: 2 },
  center:     { display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1 },
  empty:      { display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 80, textAlign: 'center' },
  senderName: { fontSize: 11, color: 'var(--t3)', marginLeft: 14, marginBottom: 2 },
  bubble:     { maxWidth: '72%', padding: '9px 14px', fontSize: 14, lineHeight: 1.5, wordBreak: 'break-word' },
  inputRow:   { display: 'flex', gap: 10, padding: '10px 14px', background: 'var(--bg-card)', borderTop: '1px solid var(--border)', flexShrink: 0, paddingBottom: 'calc(10px + env(safe-area-inset-bottom, 0px))' },
};