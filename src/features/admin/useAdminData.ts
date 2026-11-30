import { useCallback, useEffect, useState } from 'react';
import { adminRead } from './api';
import type { AdminSection } from './types';

export function useAdminData<T>(section: AdminSection, query = '', offset = 0, filters: Record<string, unknown> = {}) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const serializedFilters = JSON.stringify(filters);
  const reload = useCallback(() => setVersion(value => value + 1), []);
  useEffect(() => {
    let active = true;
    setLoading(true); setError(null);
    void adminRead<T>(section, query, offset, JSON.parse(serializedFilters) as Record<string, unknown>)
      .then(value => { if (active) setData(value); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : 'تعذّر تحميل البيانات'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [section, query, offset, serializedFilters, version]);
  return { data, loading, error, reload };
}
