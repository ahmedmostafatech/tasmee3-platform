import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/features/auth';
import { Card, Button, Badge, Skeleton, EmptyState } from '@/components/ui';
import { Users, BookOpen, Plus, ArrowLeft } from 'lucide-react';
import { ClassItem, LessonItem, AssignmentItem } from '../types';

export const TeacherHomePage: React.FC = () => {
  const { profile } = useAuth();
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [lessons, setLessons] = useState<LessonItem[]>([]);
  const [assignments, setAssignments] = useState<AssignmentItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      if (!supabase) return;
      setIsLoading(true);
      try {
        const [classesRes, lessonsRes, assignmentsRes] = await Promise.all([
          supabase.from('classes').select('*').eq('archived', false).order('created_at', { ascending: false }),
          supabase.from('lessons').select('*').order('created_at', { ascending: false }),
          supabase.from('assignments').select('*, lesson:lessons(title), class:classes(name)').eq('active', true),
        ]);

        if (classesRes.data) setClasses(classesRes.data as ClassItem[]);
        if (lessonsRes.data) setLessons(lessonsRes.data as LessonItem[]);
        if (assignmentsRes.data) setAssignments(assignmentsRes.data as AssignmentItem[]);
      } catch (err) {
        console.error('Failed to load teacher dashboard data:', err);
      } finally {
        setIsLoading(false);
      }
    }

    loadData();
  }, []);

  return (
    <div className="space-y-8 max-w-6xl mx-auto">
      {/* Welcome Banner */}
      <div className="bg-gradient-to-l from-indigo-600 to-indigo-800 rounded-2xl p-6 md:p-8 text-white shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">أهلاً بك، {profile?.display_name}!</h1>
          <p className="text-indigo-100 text-sm mt-1">
            تابع فصولك الدراسية، أضف الطلاب، وأنشئ تدريبات الإملاء التفاعلية بكل سهولة.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link to="/teacher/classes/new">
            <Button theme="staff" variant="outline" className="bg-white/10 hover:bg-white/20 text-white border-white/20">
              <Plus className="w-4 h-4 me-1.5" />
              <span>فصل جديد</span>
            </Button>
          </Link>
          <Link to="/teacher/lessons/new">
            <Button theme="staff" variant="primary" className="bg-white text-indigo-700 hover:bg-indigo-50">
              <Plus className="w-4 h-4 me-1.5" />
              <span>درس جديد</span>
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card theme="staff" className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <p className="text-sm text-slate-500 font-medium">الفصول النشطة</p>
            <h3 className="text-2xl font-bold text-slate-800">{isLoading ? <Skeleton className="h-7 w-12" /> : classes.length}</h3>
          </div>
        </Card>

        <Card theme="staff" className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center">
            <BookOpen className="w-6 h-6" />
          </div>
          <div>
            <p className="text-sm text-slate-500 font-medium">الدروس في مكتبتك</p>
            <h3 className="text-2xl font-bold text-slate-800">{isLoading ? <Skeleton className="h-7 w-12" /> : lessons.length}</h3>
          </div>
        </Card>

        <Card theme="staff" className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <span className="text-2xl">⚡</span>
          </div>
          <div>
            <p className="text-sm text-slate-500 font-medium">الواجبات الحالية</p>
            <h3 className="text-2xl font-bold text-slate-800">{isLoading ? <Skeleton className="h-7 w-12" /> : assignments.length}</h3>
          </div>
        </Card>
      </div>

      {/* Recent Classes & Active Assignments */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Classes List */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-slate-800">فصولي الدراسية</h2>
            <Link to="/teacher/classes" className="text-sm text-indigo-600 hover:underline flex items-center gap-1">
              <span>عرض الكل</span>
              <ArrowLeft className="w-4 h-4" />
            </Link>
          </div>

          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
          ) : classes.length === 0 ? (
            <EmptyState
              theme="staff"
              title="لم تقم بإنشاء أي فصل بعد"
              description="أنشئ فصلاً دراسياً واحصل على كود الدخول الخاص بطلابك."
              action={
                <Link to="/teacher/classes/new">
                  <Button theme="staff" variant="primary">إنشاء أول فصل</Button>
                </Link>
              }
            />
          ) : (
            <div className="space-y-3">
              {classes.slice(0, 4).map((c) => (
                <Card key={c.id} theme="staff" className="flex items-center justify-between p-4 hover:border-indigo-300 transition-colors">
                  <div>
                    <h3 className="font-bold text-slate-800">{c.name}</h3>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-xs text-slate-500">كود الفصل:</span>
                      <code className="text-xs font-mono font-bold bg-slate-100 text-indigo-700 px-2 py-0.5 rounded">
                        {c.code}
                      </code>
                    </div>
                  </div>
                  <Link to={`/teacher/classes/${c.id}`}>
                    <Button theme="staff" variant="outline" className="text-xs">
                      إدارة الفصل
                    </Button>
                  </Link>
                </Card>
              ))}
            </div>
          )}
        </div>

        {/* Active Assignments */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-slate-800">الواجبات الحالية النشطة</h2>
            <Link to="/teacher/lessons" className="text-sm text-indigo-600 hover:underline flex items-center gap-1">
              <span>إسناد درس جديد</span>
              <ArrowLeft className="w-4 h-4" />
            </Link>
          </div>

          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
          ) : assignments.length === 0 ? (
            <EmptyState
              theme="staff"
              title="لا توجد واجبات نشطة حالياً"
              description="قم بإسناد درس لأحد الفصول لتمكين الطلاب من التدرب عليه."
            />
          ) : (
            <div className="space-y-3">
              {assignments.slice(0, 4).map((a) => (
                <Card key={a.id} theme="staff" className="flex items-center justify-between p-4">
                  <div>
                    <h3 className="font-bold text-slate-800">{a.lesson?.title || 'درس'}</h3>
                    <p className="text-xs text-slate-500 mt-1">الفصل: {a.class?.name}</p>
                  </div>
                  <Badge theme="staff" variant="success">نشط</Badge>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
