import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

export function useMicrophonePolicy(): boolean {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      if (!supabase) return;
      try {
        const { data, error } = await supabase.from('feature_flags').select('enabled').eq('key', 'mic_mode').maybeSingle();
        if (active) setEnabled(!error && data?.enabled === true);
      } catch { if (active) setEnabled(false); }
    };
    void refresh();
    const onFocus = () => { void refresh(); };
    window.addEventListener('focus', onFocus);
    const timer = window.setInterval(onFocus, 60000);
    return () => { active = false; clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, []);
  return enabled;
}
