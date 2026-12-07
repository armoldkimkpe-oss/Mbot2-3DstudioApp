import { createClient } from '@supabase/supabase-js';

const classroomUrl = new URL('./classroom-workspace.html', window.location.href);
const environment = import.meta.env;

function showGate(message) {
  document.documentElement.classList.add('session-verified');
  const panel = document.createElement('main');
  panel.setAttribute('role', 'alert');
  panel.style.cssText = 'position:fixed;inset:0;z-index:99999;display:grid;place-content:center;gap:16px;padding:24px;background:#0b1220;color:#f1f5f9;font:16px/1.5 system-ui,sans-serif;text-align:center';
  const heading = document.createElement('h1');
  heading.textContent = 'Sign in required';
  const detail = document.createElement('p');
  detail.textContent = message;
  const link = document.createElement('a');
  link.href = classroomUrl.href;
  link.textContent = 'Open the classroom sign-in page';
  link.style.cssText = 'color:#67e8f9;font-weight:700';
  panel.append(heading, detail, link);
  document.body.append(panel);
}

function redirectToSignIn() {
  const returnTo = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  classroomUrl.searchParams.set('returnTo', returnTo);
  window.location.replace(classroomUrl.href);
}

if (!environment.VITE_SUPABASE_URL || !environment.VITE_SUPABASE_ANON_KEY) {
  showGate('This simulator needs its Supabase sign-in settings. Ask the classroom administrator to configure the app.');
} else {
  try {
    const supabase = createClient(environment.VITE_SUPABASE_URL.trim(), environment.VITE_SUPABASE_ANON_KEY.trim());
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    if (!data.session) {
      redirectToSignIn();
    } else {
      document.documentElement.classList.add('session-verified');
      supabase.auth.onAuthStateChange((_event, session) => {
        if (!session) redirectToSignIn();
      });
    }
  } catch {
    showGate('Supabase could not verify your session. Return to the classroom sign-in page and try again.');
  }
}
