/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { MobileShell } from './components/layout/MobileShell';
import { SplashScreen } from './components/screens/SplashScreen';
import { AuthScreens } from './components/screens/AuthScreens';
import { HomeScreen } from './components/screens/HomeScreen';
import { TestsScreen } from './components/screens/TestsScreen';
import { PracticeScreen } from './components/screens/PracticeScreen';
import { PracticeSessionScreen } from './components/screens/PracticeSessionScreen';
import { PerformanceScreen } from './components/screens/PerformanceScreen';
import { MyCoursesScreen } from './components/screens/MyCoursesScreen';
import { CourseDetailScreen } from './components/screens/CourseDetailScreen';
import { ProfileScreen } from './components/screens/ProfileScreen';
import { ExamSelectionModal } from './components/screens/ExamSelectionModal';
import { TestInstructionsScreen } from './components/screens/TestInstructionsScreen';
import { TestInterfaceScreen } from './components/screens/TestInterfaceScreen';
import { ResultScreen } from './components/screens/ResultScreen';
import { SolutionsScreen } from './components/screens/SolutionsScreen';
import { LeaderboardScreen } from './components/screens/LeaderboardScreen';
import { GmailScreen } from './components/screens/GmailScreen';
import { BlogScreen } from './components/screens/BlogScreen';
import { AdminPanel } from './components/admin/AdminPanel';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { RewardCelebrationModal } from './components/common/RewardCelebrationModal';
import { OfflineIndicator } from './components/common/OfflineIndicator';

const MainScreenDispatcher: React.FC = () => {
  const { currentScreen, activeTab, setCurrentScreen, setActiveTab } = useApp();

  // 1. Splash Screen
  if (currentScreen === 'splash') {
    return (
      <MobileShell showBottomNav={false}>
        <SplashScreen />
      </MobileShell>
    );
  }

  // 2. Authentication screens (Login, Sign Up, Forgot Password)
  if (currentScreen === 'login' || currentScreen === 'signup' || currentScreen === 'forgot_password') {
    return (
      <MobileShell showBottomNav={false}>
        <AuthScreens />
      </MobileShell>
    );
  }

  // 3. Active Test Instructions
  if (currentScreen === 'test_instructions') {
    return (
      <MobileShell showBottomNav={false}>
        <TestInstructionsScreen />
      </MobileShell>
    );
  }

  // 4. Live Test Interface (CBT Examination Engine)
  if (currentScreen === 'test_interface') {
    return (
      <MobileShell showBottomNav={false}>
        <TestInterfaceScreen />
      </MobileShell>
    );
  }

  // 5. Test Result Screen
  if (currentScreen === 'result') {
    return (
      <MobileShell showBottomNav={false}>
        <ResultScreen />
      </MobileShell>
    );
  }

  // 6. Test Solutions Screen
  if (currentScreen === 'solutions') {
    return (
      <MobileShell showBottomNav={false}>
        <SolutionsScreen />
      </MobileShell>
    );
  }

  // 7. National Leaderboard Screen
  if (currentScreen === 'leaderboard') {
    return (
      <MobileShell showBottomNav={false}>
        <LeaderboardScreen />
      </MobileShell>
    );
  }

  // 8. Exam Selection Screen
  if (currentScreen === 'exam_selection') {
    return (
      <MobileShell showBottomNav={false}>
        <ExamSelectionModal />
      </MobileShell>
    );
  }

  // 9. Practice Session Screen
  if (currentScreen === 'practice_session') {
    return (
      <MobileShell showBottomNav={false}>
        <PracticeSessionScreen />
      </MobileShell>
    );
  }

  // 10. Gmail Inbox & Exam Hub
  if (currentScreen === 'gmail') {
    return (
      <MobileShell showBottomNav={false}>
        <GmailScreen />
      </MobileShell>
    );
  }

  // 11. Analytics Screen (opened from Home button)
  if (currentScreen === 'analytics') {
    return (
      <MobileShell showBottomNav={false}>
        <PerformanceScreen
          onBack={() => {
            setCurrentScreen('main');
            setActiveTab('home');
          }}
        />
      </MobileShell>
    );
  }

  // 12. Course Detail Screen (opened by tapping an enrolled course)
  if (currentScreen === 'course_detail') {
    return (
      <MobileShell showBottomNav={false}>
        <CourseDetailScreen />
      </MobileShell>
    );
  }

  // 12. Dedicated Uniform Blog Site (accessible signed-in or signed-out)
  if (currentScreen === 'blog') {
    return (
      <ErrorBoundary fallbackTitle="Blog Error">
        <BlogScreen />
      </ErrorBoundary>
    );
  }

  // 13. Full-Width Admin Console (outside mobile phone shell)
  if (currentScreen === 'admin') {
    return (
      <ErrorBoundary fallbackTitle="Admin Console Error">
        <AdminPanel />
      </ErrorBoundary>
    );
  }

  // 13. Main Tabs Screen (Home, Tests, Practice, My Courses, Profile)
  return (
    <MobileShell showBottomNav={true}>
      {activeTab === 'home' && <HomeScreen />}
      {activeTab === 'tests' && <TestsScreen />}
      {activeTab === 'practice' && <PracticeScreen />}
      {activeTab === 'courses' && <MyCoursesScreen />}
      {activeTab === 'profile' && <ProfileScreen />}
    </MobileShell>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <OfflineIndicator />
        <MainScreenDispatcher />
        <RewardCelebrationModal />
      </AppProvider>
    </ErrorBoundary>
  );
}
