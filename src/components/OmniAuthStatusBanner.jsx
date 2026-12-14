import React, { useEffect, useState } from 'react';
import {
  subscribeToAuthChanges,
  signInOmniOperator,
  signOutOmniAdmin,
  OMNI_ADMIN_EMAIL
} from '../firebase';

export default function OmniAuthStatusBanner() {
  const [user, setUser] = useState(null);
  const [busy, setBusy] = useState(false);
  const [justSignedInToast, setJustSignedInToast] = useState(false);

  useEffect(() => {
    let prevEmail = null;
    const unsub = subscribeToAuthChanges((u) => {
      setUser(u);
      if (u?.email && prevEmail && prevEmail !== u.email) {
        setJustSignedInToast(true);
        setTimeout(() => setJustSignedInToast(false), 4500);
      }
      prevEmail = u?.email || '__init__';
    });
    return () => unsub();
  }, []);

  const handleSignIn = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await signInOmniOperator();
    } catch (e) {
      alert('Google Sign-In error: ' + (e?.message || e));
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await signOutOmniAdmin();
    } finally {
      setBusy(false);
    }
  };

  const isFounder =
    Boolean(user?.email && user.email.toLowerCase() === OMNI_ADMIN_EMAIL.toLowerCase());

  return (
    <>
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          padding: user ? '4px 10px 4px 6px' : '5px 12px',
          borderRadius: '999px',
          background: user
            ? 'linear-gradient(135deg, rgba(6, 38, 28, 0.95), rgba(9, 22, 34, 0.95))'
            : 'rgba(13, 19, 33, 0.92)',
          border: user
            ? '1.5px solid #10b981'
            : '1px solid rgba(251, 191, 36, 0.55)',
          boxShadow: user
            ? '0 0 12px rgba(16, 185, 129, 0.28)'
            : 'none',
          fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
          color: '#ecfdf5',
          fontSize: '11.5px',
          flexShrink: 0
        }}
      >
        {user ? (
          <>
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || user.email}
                referrerPolicy='no-referrer'
                style={{
                  width: '22px',
                  height: '22px',
                  borderRadius: '50%',
                  border: '1.5px solid #34d399',
                  objectFit: 'cover'
                }}
              />
            ) : (
              <div
                style={{
                  width: '22px',
                  height: '22px',
                  borderRadius: '50%',
                  background: '#059669',
                  color: '#fff',
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '11px'
                }}
              >
                {(user.displayName || user.email || 'O')[0].toUpperCase()}
              </div>
            )}
            <span
              style={{
                width: '7px',
                height: '7px',
                borderRadius: '50%',
                background: '#10b981',
                boxShadow: '0 0 7px #10b981',
                display: 'inline-block'
              }}
              title='Authenticated Firebase Session Active'
            />
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', lineHeight: 1.1 }}>
              <span style={{ fontWeight: 800, color: '#6ee7b7', fontSize: '11px', letterSpacing: '0.02em' }}>
                {isFounder ? '👑 FOUNDER' : '✓ SIGNED IN'}
              </span>
              <span style={{ color: '#cbd5e1', fontSize: '11px', maxWidth: '170px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user.email}
              </span>
            </div>
            <button
              type='button'
              onClick={handleSignOut}
              disabled={busy}
              style={{
                marginLeft: '2px',
                padding: '2px 8px',
                borderRadius: '999px',
                border: '1px solid rgba(248, 113, 113, 0.45)',
                background: 'rgba(127, 29, 29, 0.45)',
                color: '#fecaca',
                fontSize: '10px',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              Sign Out
            </button>
          </>
        ) : (
          <button
            type='button'
            onClick={handleSignIn}
            disabled={busy}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              background: 'transparent',
              border: 'none',
              color: '#fde68a',
              fontWeight: 700,
              fontSize: '11.5px',
              cursor: 'pointer',
              padding: 0
            }}
          >
            <span
              style={{
                width: '7px',
                height: '7px',
                borderRadius: '50%',
                background: '#f59e0b',
                display: 'inline-block'
              }}
            />
            {busy ? '⏳ Signing in...' : '🔑 Sign In with Google'}
          </button>
        )}
      </div>

      {justSignedInToast && user && (
        <div
          style={{
            position: 'fixed',
            bottom: '64px',
            right: '16px',
            zIndex: 9999,
            padding: '9px 14px',
            borderRadius: '10px',
            background: 'rgba(6, 78, 59, 0.96)',
            border: '1px solid #34d399',
            boxShadow: '0 8px 20px rgba(0, 0, 0, 0.6)',
            color: '#ecfdf5',
            fontSize: '12px',
            fontWeight: 600
          }}
        >
          ✅ Signed in as <strong style={{ color: '#6ee7b7' }}>{user.email}</strong>
        </div>
      )}
    </>
  );
}
