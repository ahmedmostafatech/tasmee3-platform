import React, { useState } from 'react';
import {
  Button,
  Card,
  Input,
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
  Badge,
  EmptyState,
  Skeleton,
  Spinner,
  toast,
} from '@/components/ui';
import { Sparkles } from 'lucide-react';

export const UiDemoPage: React.FC = () => {
  const [theme, setTheme] = useState<'kid' | 'staff'>('kid');

  return (
    <div
      className={`min-h-screen p-8 transition-colors ${
        theme === 'kid' ? 'bg-kid-bg text-kid-ink font-kid' : 'bg-staff-bg text-staff-ink font-staff'
      }`}
      data-theme={theme}
      dir="rtl"
    >
      <div className="max-w-4xl mx-auto space-y-8">
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-6">
          <div>
            <h1 className="text-3xl font-bold">معرض عناصر الواجهة (UI Kit Demo)</h1>
            <p className="text-slate-500 text-sm mt-1">
              مكتبة المكونات الموحدة التي تدعم ثيم الأطفال (Kid Theme) وثيم المعلمين/الإدارة (Staff Theme)
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              theme="staff"
              variant={theme === 'kid' ? 'primary' : 'outline'}
              onClick={() => setTheme('kid')}
            >
              ثيم الأطفال (Kid)
            </Button>
            <Button
              theme="staff"
              variant={theme === 'staff' ? 'primary' : 'outline'}
              onClick={() => setTheme('staff')}
            >
              ثيم المعلمين (Staff)
            </Button>
          </div>
        </header>

        {/* Buttons */}
        <section className="space-y-4">
          <h2 className="text-xl font-bold">1. الأزرار (Buttons)</h2>
          <div className="flex flex-wrap items-center gap-4">
            <Button theme={theme} variant="primary">
              زر أساسي
            </Button>
            <Button theme={theme} variant="secondary">
              زر ثانوي
            </Button>
            <Button theme={theme} variant="outline">
              زر محدد
            </Button>
            <Button theme={theme} variant="danger">
              زر تحذير
            </Button>
            <Button
              theme={theme}
              variant="primary"
              onClick={() => toast.success('رسالة تجريبية ناجحة!')}
            >
              تجربة التوست (Toast)
            </Button>
          </div>
        </section>

        {/* Inputs */}
        <section className="space-y-4">
          <h2 className="text-xl font-bold">2. حقول الإدخال (Inputs)</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input theme={theme} placeholder="أدخل اسم الطالب أو الرمز..." />
            <Input theme={theme} placeholder="حقل معطل" disabled />
          </div>
        </section>

        {/* Cards */}
        <section className="space-y-4">
          <h2 className="text-xl font-bold">3. البطاقات (Cards)</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card theme={theme}>
              <h3 className="font-bold text-lg mb-2">بطاقة نموذجية</h3>
              <p className="text-sm opacity-80 mb-4">
                هذا النص تجريبي لعرض أسلوب وتصميم البطاقات في الثيم المختار.
              </p>
              <Button theme={theme} variant="secondary">
                إجراء سريع
              </Button>
            </Card>

            <Card theme={theme}>
              <h3 className="font-bold text-lg mb-2">بطاقة فارغة (Empty State)</h3>
              <EmptyState
                theme={theme}
                icon={<Sparkles className="w-8 h-8 mx-auto" />}
                title="لا توجد دروس حالياً"
                description="ابدأ بإضافة درس جديد أو اختر من القوالب الجاهزة."
                action={
                  <Button theme={theme} variant="primary">
                    إضافة درس
                  </Button>
                }
              />
            </Card>
          </div>
        </section>

        {/* Badges, Skeletons, Spinners */}
        <section className="space-y-4">
          <h2 className="text-xl font-bold">4. الشارات والتحميل (Badges, Skeletons, Spinners)</h2>
          <div className="flex flex-wrap items-center gap-3">
            <Badge theme={theme} variant="default">افتراضي</Badge>
            <Badge theme={theme} variant="success">مكتمل</Badge>
            <Badge theme={theme} variant="warning">قيد المراجعة</Badge>
            <Badge theme={theme} variant="danger">متأخر</Badge>
            <Spinner theme={theme} size="md" />
          </div>
          <div className="space-y-2 max-w-sm mt-4">
            <Skeleton theme={theme} className="h-6 w-3/4" />
            <Skeleton theme={theme} className="h-4 w-full" />
            <Skeleton theme={theme} className="h-4 w-1/2" />
          </div>
        </section>

        {/* Dialog & Tabs */}
        <section className="space-y-4">
          <h2 className="text-xl font-bold">5. النوافذ المنبثقة والتبويبات (Dialog & Tabs)</h2>
          <div className="flex items-center gap-4">
            <Dialog>
              <DialogTrigger asChild>
                <Button theme={theme} variant="outline">
                  فتح نافذة منبثقة (Dialog)
                </Button>
              </DialogTrigger>
              <DialogContent theme={theme}>
                <DialogHeader>
                  <DialogTitle>تأكيد العملية</DialogTitle>
                  <DialogDescription>
                    هل أنت متأكد من رغبتك في تنفيذ هذا الإجراء؟ لا يمكن التراجع بعد التأكيد.
                  </DialogDescription>
                </DialogHeader>
                <div className="flex justify-end gap-2 mt-4">
                  <Button theme={theme} variant="primary">
                    موافق
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>

          <Tabs defaultValue="tab1" className="w-full">
            <TabsList theme={theme}>
              <TabsTrigger theme={theme} value="tab1">الطلاب</TabsTrigger>
              <TabsTrigger theme={theme} value="tab2">الواجبات</TabsTrigger>
              <TabsTrigger theme={theme} value="tab3">النتائج</TabsTrigger>
            </TabsList>
            <TabsContent value="tab1" className="p-4 bg-white/50 rounded-lg">
              محتوى قائمة الطلاب
            </TabsContent>
            <TabsContent value="tab2" className="p-4 bg-white/50 rounded-lg">
              محتوى الواجبات المخصصة
            </TabsContent>
            <TabsContent value="tab3" className="p-4 bg-white/50 rounded-lg">
              محتوى تحليل النتائج
            </TabsContent>
          </Tabs>
        </section>

        {/* Table */}
        <section className="space-y-4">
          <h2 className="text-xl font-bold">6. الجداول (Tables)</h2>
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>اسم الطالب</TableHead>
                  <TableHead>الفصل</TableHead>
                  <TableHead>نسبة الإتقان</TableHead>
                  <TableHead>الحالة</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell className="font-medium">عمر أحمد</TableCell>
                  <TableCell>الصف الأول (أ)</TableCell>
                  <TableCell>95%</TableCell>
                  <TableCell><Badge variant="success">ممتاز</Badge></TableCell>
                </TableRow>
                <TableRow>
                  <TableCell className="font-medium">مريم خالد</TableCell>
                  <TableCell>الصف الأول (أ)</TableCell>
                  <TableCell>82%</TableCell>
                  <TableCell><Badge variant="default">جيد جداً</Badge></TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </section>
      </div>
    </div>
  );
};
