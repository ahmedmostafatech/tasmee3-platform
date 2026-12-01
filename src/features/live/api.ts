import { supabase } from '@/lib/supabase';
import type { ClassroomLiveSnapshot } from './progress';

export async function loadClassroomLive(classId: string): Promise<ClassroomLiveSnapshot> {
  if (!supabase) throw new Error('Live classroom is not configured');
  const { data, error } = await supabase.rpc('classroom_live_snapshot', { p_class_id: classId });
  if (error || !data || !Array.isArray(data.students) || !Array.isArray(data.assignments) || !Array.isArray(data.progress)) {
    throw new Error('Live classroom is unavailable');
  }
  return data as ClassroomLiveSnapshot;
}
