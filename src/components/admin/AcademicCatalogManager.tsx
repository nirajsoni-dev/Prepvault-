import React, { useState } from 'react';
import { CustomClassLevel, CustomExamCategory } from '../../types';
import {
  adminDeleteCustomClassLevel,
  adminDeleteCustomExamCategory,
  adminSaveCustomClassLevel,
  adminSaveCustomExamCategory,
} from '../../firebase/academicCatalogService';
import { GraduationCap, Layers, Plus, Trash2 } from 'lucide-react';

interface AcademicCatalogManagerProps {
  customClasses: CustomClassLevel[];
  customExamCategories: CustomExamCategory[];
  isReadOnly?: boolean;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
  onConfirm: (opts: { title: string; message: string; confirmLabel: string; onConfirm: () => Promise<void> }) => void;
}

export const AcademicCatalogManager: React.FC<AcademicCatalogManagerProps> = ({
  customClasses,
  customExamCategories,
  isReadOnly = false,
  onRefresh,
  onToast,
  onConfirm,
}) => {
  // Class level form state
  const [className, setClassName] = useState('');
  const [classCode, setClassCode] = useState('');
  const [classOrder, setClassOrder] = useState(customClasses.length + 1);
  const [savingClass, setSavingClass] = useState(false);

  // Exam category form state
  const [examName, setExamName] = useState('');
  const [examShort, setExamShort] = useState('');
  const [examCode, setExamCode] = useState('');
  const [examOrder, setExamOrder] = useState(customExamCategories.length + 1);
  const [savingExam, setSavingExam] = useState(false);

  const handleAddClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!className.trim()) {
      onToast('Class name is required (e.g. Class 9, Class 6).', 'error');
      return;
    }
    setSavingClass(true);
    try {
      await adminSaveCustomClassLevel({
        name: className.trim(),
        code: classCode.trim().toUpperCase(),
        order: Number(classOrder) || customClasses.length + 1,
        isActive: true,
      });
      setClassName('');
      setClassCode('');
      setClassOrder(customClasses.length + 2);
      onToast('Class added successfully');
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to add class.', 'error');
    } finally {
      setSavingClass(false);
    }
  };

  const handleToggleClass = async (item: CustomClassLevel) => {
    try {
      await adminSaveCustomClassLevel(
        { name: item.name, code: item.code, order: item.order, isActive: !item.isActive },
        item.id
      );
      onToast(`${item.name} ${!item.isActive ? 'activated' : 'hidden'}`);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update class.', 'error');
    }
  };

  const handleDeleteClass = (item: CustomClassLevel) => {
    onConfirm({
      title: 'Delete class',
      message: `Remove "${item.name}" from your custom classes list?`,
      confirmLabel: 'Delete',
      onConfirm: async () => {
        try {
          await adminDeleteCustomClassLevel(item.id, item.name);
          onToast(`Deleted ${item.name}`);
          await onRefresh();
        } catch (err) {
          onToast(err instanceof Error ? err.message : 'Failed to delete class.', 'error');
        }
      },
    });
  };

  const handleAddExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!examName.trim()) {
      onToast('Exam category name is required.', 'error');
      return;
    }
    setSavingExam(true);
    try {
      await adminSaveCustomExamCategory({
        name: examName.trim(),
        shortName: examShort.trim() || examName.trim().slice(0, 24),
        code: examCode.trim().toUpperCase(),
        order: Number(examOrder) || customExamCategories.length + 1,
        isActive: true,
      });
      setExamName('');
      setExamShort('');
      setExamCode('');
      setExamOrder(customExamCategories.length + 2);
      onToast('Exam category added successfully');
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to add exam category.', 'error');
    } finally {
      setSavingExam(false);
    }
  };

  const handleToggleExam = async (item: CustomExamCategory) => {
    try {
      await adminSaveCustomExamCategory(
        {
          name: item.name,
          shortName: item.shortName,
          code: item.code,
          order: item.order,
          isActive: !item.isActive,
        },
        item.id
      );
      onToast(`${item.shortName} ${!item.isActive ? 'activated' : 'hidden'}`);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update exam category.', 'error');
    }
  };

  const handleDeleteExam = (item: CustomExamCategory) => {
    onConfirm({
      title: 'Delete exam category',
      message: `Remove "${item.name}" from your custom exam categories?`,
      confirmLabel: 'Delete',
      onConfirm: async () => {
        try {
          await adminDeleteCustomExamCategory(item.id, item.name);
          onToast(`Deleted ${item.shortName}`);
          await onRefresh();
        } catch (err) {
          onToast(err instanceof Error ? err.message : 'Failed to delete exam category.', 'error');
        }
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-4 text-xs text-slate-600">
        Yahan se aap <strong>Target Exams</strong> (right side — jaise NDA, Boards, Olympiad) add kar sakte hain jo seedhe students ke <strong>Target Exam</strong> popup, Signup, Home, Batches, Tests, PYQs, Banners, Blogs aur Leaderboard mein dikhengi. Left side par custom <strong>Classes</strong> (jaise Class 6, 9, 10) hain jo Batch aur PYQ dropdowns aur auto-PDF IDs mein use hoti hain.
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Custom Classes Card */}
        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <GraduationCap className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Classes</h3>
                <p className="text-[11px] text-slate-500">{customClasses.length} custom classes added</p>
              </div>
            </div>
          </div>

          {!isReadOnly && (
            <form onSubmit={handleAddClass} className="p-4 bg-slate-50/70 border-b border-slate-100 space-y-2.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={className}
                  onChange={e => setClassName(e.target.value)}
                  placeholder="e.g. Class 6 / 9th / 10th"
                  className="sm:col-span-2 h-9 px-3 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500"
                />
                <input
                  type="text"
                  maxLength={8}
                  value={classCode}
                  onChange={e => setClassCode(e.target.value.toUpperCase())}
                  placeholder="ID Code (06)"
                  className="h-9 px-3 bg-white border border-slate-200 rounded-lg font-mono uppercase focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-500">Order:</span>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={classOrder}
                    onChange={e => setClassOrder(Number(e.target.value))}
                    className="w-16 h-8 px-2 bg-white border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingClass}
                  className="h-8 px-3.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {savingClass ? 'Adding...' : 'Add Class'}
                </button>
              </div>
            </form>
          )}

          <div className="divide-y divide-slate-100">
            {customClasses.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No custom classes added yet. Use the form above to add Class 6th, 9th, 10th, or any class you teach.
              </div>
            ) : (
              customClasses.map(item => (
                <div key={item.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono text-[10px] font-bold bg-slate-100 border border-slate-200 text-slate-700 px-1.5 py-0.5 rounded">
                      {item.code}
                    </span>
                    <span className="font-semibold text-slate-900 truncate">{item.name}</span>
                    {!item.isActive && (
                      <span className="text-[10px] font-medium text-slate-400">Hidden</span>
                    )}
                  </div>
                  {!isReadOnly && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleClass(item)}
                        className="px-2 py-1 text-[10px] font-semibold border border-slate-200 rounded-md hover:bg-slate-50 text-slate-600 cursor-pointer"
                      >
                        {item.isActive ? 'Hide' : 'Show'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteClass(item)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                        title="Delete class"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </section>

        {/* Custom Exam Categories Card */}
        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
                <Layers className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Exam Categories</h3>
                <p className="text-[11px] text-slate-500">{customExamCategories.length} custom categories added</p>
              </div>
            </div>
          </div>

          {!isReadOnly && (
            <form onSubmit={handleAddExam} className="p-4 bg-slate-50/70 border-b border-slate-100 space-y-2.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={examName}
                  onChange={e => setExamName(e.target.value)}
                  placeholder="Full name (e.g. Board Exams)"
                  className="sm:col-span-2 h-9 px-3 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
                />
                <input
                  type="text"
                  maxLength={24}
                  value={examShort}
                  onChange={e => setExamShort(e.target.value)}
                  placeholder="Short (Boards)"
                  className="h-9 px-3 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={8}
                    value={examCode}
                    onChange={e => setExamCode(e.target.value.toUpperCase())}
                    placeholder="Code (BRD)"
                    className="w-24 h-8 px-2.5 bg-white border border-slate-200 rounded-lg font-mono uppercase"
                  />
                  <span className="text-[11px] text-slate-500">Order:</span>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={examOrder}
                    onChange={e => setExamOrder(Number(e.target.value))}
                    className="w-16 h-8 px-2 bg-white border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingExam}
                  className="h-8 px-3.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {savingExam ? 'Adding...' : 'Add Category'}
                </button>
              </div>
            </form>
          )}

          <div className="divide-y divide-slate-100">
            {customExamCategories.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No custom exam categories added yet. Add JEE, NEET, Boards, Olympiad, NDA, or any category you want.
              </div>
            ) : (
              customExamCategories.map(item => (
                <div key={item.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono text-[10px] font-bold bg-indigo-50 border border-indigo-200 text-indigo-700 px-1.5 py-0.5 rounded">
                      {item.code}
                    </span>
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">{item.name}</div>
                      <div className="text-[10px] text-slate-500">{item.shortName}</div>
                    </div>
                    {!item.isActive && (
                      <span className="text-[10px] font-medium text-slate-400">Hidden</span>
                    )}
                  </div>
                  {!isReadOnly && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleExam(item)}
                        className="px-2 py-1 text-[10px] font-semibold border border-slate-200 rounded-md hover:bg-slate-50 text-slate-600 cursor-pointer"
                      >
                        {item.isActive ? 'Hide' : 'Show'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteExam(item)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                        title="Delete exam category"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
