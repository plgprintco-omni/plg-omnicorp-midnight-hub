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
      if (u?.email && prevEmail !== u.email) {
        setJustSignedInToast(true);
        setTimeout(() => setJustSignedInToast(false), 5500);
      }
      prevEmail = u?.email || null;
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
          position: 'fixed',
          top: '10px',
          right: '14px',
          zIndex: 2147483000,
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: user ? '5px 11px 5px 7px' : '6px 12px',
          borderRadius: '999px',
          background: user
            ? 'linear-gradient(135deg, rgba(6, 38, 28, 0.96), rgba(9, 22, 34, 0.96))'
            : 'rgba(13, 19, 33, 0.94)',
          border: user
            ? '1.5px solid #10b981'
            : '1px solid rgba(251, 191, 36, 0.55)',
          boxShadow: user
            ? '0 0 18px rgba(16, 185, 129, 0.42), 0 4px 14px rgba(0,0,0,0.65)'
            : '0 4px 14px rgba(0,0,0,0.55)',
          backdropFilter: 'blur(10px)',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          color: '#ecfdf5',
          fontSize: '12px'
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
                  width: '26px',
                  height: '26px',
                  borderRadius: '50%',
                  border: '1.5px solid #34d399',
                  objectFit: 'cover'
                }}
              />
            ) : (
              <div
                style={{
                  width: '26px',
                  height: '26px',
                  borderRadius: '50%',
                  background: '#059669',
                  color: '#fff',
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '12px'
                }}
              >
                {(user.displayName || user.email || 'O')[0].toUpperCase()}
              </div>
            )}
            <span
              style={{
                width: '8px',
                height: '8px',
                borderRadius: '50%',
                background: '#10b981',
                boxShadow: '0 0 8px #10b981',
                display: 'inline-block'
              }}
              title='Authenticated Firebase Session Active'
            />
            <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.15 }}>
              <span style={{ fontWeight: 700, color: '#6ee7b7', fontSize: '11px', letterSpacing: '0.03em' }}>
                {isFounder ? '👑 FOUNDER SIGNED IN' : '✓ SIGNED IN'}
              </span>
              <span style={{ color: '#d1fae5', fontSize: '11px', maxWidth: '185px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user.displayName ? (user.displayName + ' (' + user.email + ')') : user.email}
              </span>
            </div>
            <button
              type='button'
              onClick={handleSignOut}
              disabled={busy}
              style={{
                marginLeft: '4px',
                padding: '3px 8px',
                borderRadius: '999px',
                border: '1px solid rgba(248, 113, 113, 0.45)',
                background: 'rgba(127, 29, 29, 0.45)',
                color: '#fecaca',
                fontSize: '10.5px',
                fontWeight: 600,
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
              fontSize: '12px',
              cursor: 'pointer',
              padding: 0
            }}
          >
            <span
              style={{
                width: '8px',
                height: '8px',
                borderRadius: '50%',
                background: '#f59e0b',
                display: 'inline-block'
              }}
            />
            {busy ? '⏳ Signing in...' : '🔑 Not Signed In — Sign In with Google'}
          </button>
        )}
      </div>

      {justSignedInToast && user && (
        <div
          style={{
            position: 'fixed',
            top: '54px',
            right: '14px',
            zIndex: 2147483001,
            padding: '10px 16px',
            borderRadius: '12px',
            background: 'rgba(6, 78, 59, 0.97)',
            border: '1.5px solid #34d399',
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.65)',
            color: '#ecfdf5',
            fontSize: '12.5px',
            fontWeight: 600
          }}
        >
          ✅ Authenticated as <strong style={{ color: '#6ee7b7' }}>{user.email}</strong>{' '}
          {isFounder ? '(PLG OMNIcorp Founder / Super-Admin)' : '(Verified Operative)'}
        </div>
      )}
    </>
  );
}
