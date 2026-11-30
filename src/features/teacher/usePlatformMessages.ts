import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

interface MessageFlag { key: string; enabled: boolean; meta: unknown }
export interface PlatformMessages { maintenance: string | null; support: string | null }

export function platformMessages(flags: MessageFlag[]): PlatformMessages {
  const read = (key: string) => {
    const flag = flags.find(item => item.key === key && item.enabled);
    if (!flag || typeof flag.meta !== 'object' || !flag.meta || !('text' in flag.meta)) return null;
    return typeof flag.meta.text === 'string' ? flag.meta.text.trim().slice(0, 500) || null : null;
  };
  return { maintenance: read('maintenance_banner'), support: read('support_contact') };
}

export function usePlatformMessages(): PlatformMessages {
  const [messages, setMessages] = useState<PlatformMessages>({ maintenance: null, support: null });
  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!supabase) return;
      try {
        const { data, error } = await supabase.from('feature_flags').select('key,enabled,meta')
          .in('key', ['maintenance_banner', 'support_contact']);
        if (!error && active) setMessages(platformMessages(data ?? []));
      } catch { /* An unavailable advisory message must not interrupt teaching. */ }
    };
    void load();
    const interval = window.setInterval(() => { void load(); }, 60000);
    const focus = () => { void load(); };
    window.addEventListener('focus', focus);
    return () => { active = false; clearInterval(interval); window.removeEventListener('focus', focus); };
  }, []);
  return messages;
}
