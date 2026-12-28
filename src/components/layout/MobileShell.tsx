import React, { ReactNode } from 'react';
import { useApp } from '../../context/AppContext';
import { MainTab } from '../../types';
import { EXAMS_LIST } from '../../data/mockData';
import { Logo } from '../common/Logo';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../../firebase/adminService';
import {
  Home,
  FileText,
  BookOpen,
  GraduationCap,
  User as UserIcon,
  Trophy,
  Mail,
  Newspaper,
  Shield,
  ChevronRight,
} from 'lucide-react';

interface MobileShellProps {
  children: ReactNode;
  showBottomNav?: boolean;
}

export const MobileShell: React.FC<MobileShellProps> = ({
  children,
  showBottomNav = true,
}) => {
  const {
    activeTab,
    setActiveTab,
    currentScreen,
    setCurrentScreen,
    openBlog,
    currentUser,
    selectedExam,
    isAdmin,
  } = useApp();

  const handleTabClick = (tab: MainTab) => {
    setActiveTab(tab);
    if (currentScreen !== 'main') {
      setCurrentScreen('main');
    }
  };

  const navItems: { id: MainTab; label: string; icon: React.ElementType }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'tests', label: 'Tests', icon: FileText },
    { id: 'practice', label: 'Practice', icon: BookOpen },
    { id: 'courses', label: 'Course', icon: GraduationCap },
    { id: 'profile', label: 'Profile', icon: UserIcon },
  ];

  const activeExam = EXAMS_LIST.find(e => e.id === selectedExam) || EXAMS_LIST[0];
  const canOpenAdmin =
    isAdmin || currentUser?.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;

  const isMainShell = showBottomNav && currentScreen === 'main';

  // Focused full-viewport screens (Splash, Auth, CBT Exam, Instructions, Solutions, etc.)
  if (!isMainShell) {
    const isFullBleed =
      currentScreen === 'splash' ||
      currentScreen === 'login' ||
      currentScreen === 'signup' ||
      currentScreen === 'forgot_password';

    return (
      <div className="min-h-screen w-full bg-[#F6F7F9] text-slate-900 flex flex-col">
        {isFullBleed ? (
          children
        ) : (
          <div className="flex-1 w-full max-w-4xl mx-auto flex flex-col bg-[#F6F7F9] lg:py-6 lg:px-6">
            <div className="flex-1 flex flex-col bg-white lg:rounded-2xl lg:border lg:border-slate-200/80 overflow-hidden min-h-0">
              {children}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-[#F6F7F9] text-slate-900 flex">
      {/* Desktop Sidebar Navigation Rail */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-slate-200/80 sticky top-0 h-screen">
        <div className="h-16 px-6 flex items-center border-b border-slate-100 shrink-0">
          <button
            type="button"
            onClick={() => handleTabClick('home')}
            className="cursor-pointer"
          >
            <Logo size="sm" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
          <div className="space-y-1">
            {navItems.map(item => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleTabClick(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-emerald-50 text-emerald-700 font-semibold'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <Icon
                    className={`w-[18px] h-[18px] shrink-0 ${
                      isActive ? 'text-emerald-600 stroke-[2.2]' : 'text-slate-400 stroke-[1.8]'
                    }`}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="pt-5 border-t border-slate-100 space-y-1">
            <span className="px-3.5 text-[11px] font-medium text-slate-400 block mb-2">
              Workspace
            </span>

            <button
              type="button"
              onClick={() => setCurrentScreen('leaderboard')}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Trophy className="w-[18px] h-[18px] text-slate-400 shrink-0 stroke-[1.8]" />
              <span>Leaderboard</span>
            </button>

            <button
              type="button"
              onClick={() => setCurrentScreen('gmail')}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Mail className="w-[18px] h-[18px] text-slate-400 shrink-0 stroke-[1.8]" />
              <span>Gmail &amp; Notices</span>
            </button>

            <button
              type="button"
              onClick={() => openBlog()}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Newspaper className="w-[18px] h-[18px] text-slate-400 shrink-0 stroke-[1.8]" />
              <span>Blog &amp; Updates</span>
            </button>

            {canOpenAdmin && (
              <button
                type="button"
                onClick={() => setCurrentScreen('admin')}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Shield className="w-[18px] h-[18px] text-slate-500 shrink-0 stroke-[1.8]" />
                <span>Admin Panel</span>
              </button>
            )}
          </div>
        </nav>

        {/* Bottom Student Profile Summary */}
        <div className="p-4 border-t border-slate-100 shrink-0 space-y-3">
          <button
            type="button"
            onClick={() => setCurrentScreen('exam_selection')}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 transition-colors text-left cursor-pointer"
          >
            <div className="min-w-0">
              <span className="text-[11px] text-slate-500 block">Target Exam</span>
              <span className="text-xs font-semibold text-slate-900 truncate block">
                {activeExam.shortName}
              </span>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => handleTabClick('profile')}
            className="w-full flex items-center gap-3 px-1.5 py-1 rounded-xl hover:bg-slate-50 transition-colors text-left cursor-pointer"
          >
            <div className="w-9 h-9 rounded-full bg-slate-900 text-white text-sm font-semibold flex items-center justify-center shrink-0">
              {currentUser?.name ? currentUser.name.charAt(0).toUpperCase() : 'S'}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-slate-900 truncate">
                {currentUser?.name || 'Student'}
              </div>
              <div className="text-[11px] text-slate-500 tabular-nums truncate">
                {(currentUser?.xp ?? 0).toLocaleString()} XP · {currentUser?.streakDays ?? 0}d streak
              </div>
            </div>
          </button>
        </div>
      </aside>

      {/* Main Scrollable Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        <main className="flex-1 w-full max-w-6xl mx-auto flex flex-col pb-20 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar */}
      <nav
        aria-label="Primary navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/80 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      >
        <div className="grid grid-cols-5 items-center max-w-md mx-auto">
          {navItems.map(item => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleTabClick(item.id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-xl transition-colors duration-150 cursor-pointer ${
                  isActive ? 'text-emerald-700' : 'text-slate-500 hover:text-slate-900'
                }`}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon
                  className={`w-5 h-5 ${
                    isActive ? 'text-emerald-600 stroke-[2.3]' : 'stroke-[1.7]'
                  }`}
                />
                <span className={`text-[11px] leading-none tracking-tight ${isActive ? 'font-semibold' : 'font-medium'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
