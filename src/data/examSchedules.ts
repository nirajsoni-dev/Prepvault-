import { BuiltinExamType, ExamType } from '../types';

export interface ExamSession {
  id: string;
  name: string;
  targetDate: string; // ISO date string
  isPrimary?: boolean;
  notes?: string;
}

export interface ExamMilestone {
  title: string;
  targetDate: string;
  description: string;
  completed?: boolean;
}

export interface ExamScheduleConfig {
  examId: ExamType;
  examFullName: string;
  conductingBody: string;
  sessions: ExamSession[];
  prepCycleStartDate: string; // For % elapsed calculation
  recommendedDailyQuestions: number;
  criticalFocusSummary: string;
  milestones: ExamMilestone[];
}

export const EXAM_SCHEDULES: Record<BuiltinExamType, ExamScheduleConfig> = {
  'jee-main': {
    examId: 'jee-main',
    examFullName: 'JEE Main 2027 (Joint Entrance Examination)',
    conductingBody: 'National Testing Agency (NTA)',
    prepCycleStartDate: '2026-04-01T00:00:00',
    recommendedDailyQuestions: 40,
    criticalFocusSummary: 'High-yield Mechanics, Organic Mechanisms & Calculus speed drill',
    sessions: [
      {
        id: 'session-1',
        name: 'Session 1 (January Attempt)',
        targetDate: '2027-01-24T09:00:00',
        isPrimary: true,
        notes: 'Highest probability of peak percentile with lower cutoff competition.',
      },
      {
        id: 'session-2',
        name: 'Session 2 (April Attempt)',
        targetDate: '2027-04-06T09:00:00',
        notes: 'Second and final attempt for score improvement.',
      },
    ],
    milestones: [
      {
        title: 'Registration Closes',
        targetDate: '2026-11-30T23:59:59',
        description: 'Complete NTA application form and exam city choice selection.',
      },
      {
        title: 'Syllabus Freeze & Formula Vault',
        targetDate: '2026-12-20T23:59:59',
        description: 'Finish all primary topics and start dedicated error log revisions.',
      },
      {
        title: 'Full-Length CBT Mocks Phase',
        targetDate: '2027-01-05T09:00:00',
        description: 'Take 2 full 3-hour mock tests every week in real examination slots.',
      },
      {
        title: 'JEE Main Session 1 D-Day',
        targetDate: '2027-01-24T09:00:00',
        description: 'All-India CBT Examination begins across designated centers.',
      },
    ],
  },

  'jee-advanced': {
    examId: 'jee-advanced',
    examFullName: 'JEE Advanced 2027 (IIT Entrance)',
    conductingBody: 'IIT Joint Admission Board (JAB)',
    prepCycleStartDate: '2026-04-01T00:00:00',
    recommendedDailyQuestions: 35,
    criticalFocusSummary: 'Multi-concept problems, numerical tolerances & matrix-match rigor',
    sessions: [
      {
        id: 'paper-1-2',
        name: 'Paper 1 & Paper 2 (Single Day)',
        targetDate: '2027-05-23T09:00:00',
        isPrimary: true,
        notes: 'Mandatory 6-hour endurance across two sessions (09:00-12:00 & 14:30-17:30).',
      },
    ],
    milestones: [
      {
        title: 'JEE Main Qualification',
        targetDate: '2027-02-15T18:00:00',
        description: 'Target top 2,50,000 all-India candidates qualifying cutoff.',
      },
      {
        title: 'Advanced Rigor Sprint',
        targetDate: '2027-04-15T09:00:00',
        description: 'Intense practice on multi-correct and partial marking problems.',
      },
      {
        title: 'JEE Advanced Examination D-Day',
        targetDate: '2027-05-23T09:00:00',
        description: 'National entrance for Indian Institutes of Technology (IITs).',
      },
    ],
  },

  'neet': {
    examId: 'neet',
    examFullName: 'NEET UG 2027 (National Eligibility cum Entrance Test)',
    conductingBody: 'National Testing Agency (NTA)',
    prepCycleStartDate: '2026-04-01T00:00:00',
    recommendedDailyQuestions: 65,
    criticalFocusSummary: 'NCERT line-by-line Biology retention + Physics calculation speed',
    sessions: [
      {
        id: 'neet-single',
        name: 'National Examination (Single Pen-Paper Shift)',
        targetDate: '2027-05-02T14:00:00',
        isPrimary: true,
        notes: 'Pen and paper OMR mode: 200 minutes for 180 questions.',
      },
    ],
    milestones: [
      {
        title: 'NCERT 2nd Revision Completion',
        targetDate: '2026-12-31T23:59:59',
        description: 'Master all diagrams, summary boxes, and exemplar problems.',
      },
      {
        title: 'Speed & Negative Marking Audit',
        targetDate: '2027-03-01T09:00:00',
        description: 'Strict timer drills aiming for <45 seconds per Biology question.',
      },
      {
        title: 'NEET UG All-India D-Day',
        targetDate: '2027-05-02T14:00:00',
        description: 'Single attempt nationwide for MBBS, BDS & Allied Medical seats.',
      },
    ],
  },

  'cuet': {
    examId: 'cuet',
    examFullName: 'CUET UG 2027 (Common University Entrance Test)',
    conductingBody: 'National Testing Agency (NTA)',
    prepCycleStartDate: '2026-05-01T00:00:00',
    recommendedDailyQuestions: 35,
    criticalFocusSummary: 'Domain specific Class 12 concepts + General Aptitude & English comprehension',
    sessions: [
      {
        id: 'cuet-main',
        name: 'CUET UG Window',
        targetDate: '2027-05-16T09:00:00',
        isPrimary: true,
        notes: 'Multi-slot CBT test for central universities including DU, BHU, and JNU.',
      },
    ],
    milestones: [
      {
        title: 'Class 12 Boards Convergence',
        targetDate: '2027-03-25T18:00:00',
        description: 'Harmonize board exam revision with objective CUET question patterns.',
      },
      {
        title: 'General Test Speed Mocks',
        targetDate: '2027-04-20T09:00:00',
        description: 'Timed sectional practice for Current Affairs and Numerical Ability.',
      },
      {
        title: 'CUET Examination Window Opens',
        targetDate: '2027-05-16T09:00:00',
        description: 'National CBT exam series commences across the country.',
      },
    ],
  },

  'ssc': {
    examId: 'ssc',
    examFullName: 'SSC CGL / CHSL Tier 1 2026-27',
    conductingBody: 'Staff Selection Commission (SSC)',
    prepCycleStartDate: '2026-06-01T00:00:00',
    recommendedDailyQuestions: 50,
    criticalFocusSummary: 'Arithmetic shortcuts, Reasoning puzzles & English vocab accuracy',
    sessions: [
      {
        id: 'tier-1',
        name: 'Tier 1 CBT Examination',
        targetDate: '2026-12-15T10:00:00',
        isPrimary: true,
        notes: '60 minutes for 100 questions. Speed and negative marking prevention are critical.',
      },
      {
        id: 'tier-2',
        name: 'Tier 2 Mains Examination',
        targetDate: '2027-03-20T10:00:00',
        notes: 'Merit deciding phase with Higher Math, Computer Knowledge & English.',
      },
    ],
    milestones: [
      {
        title: 'Tier 1 Admit Card Status',
        targetDate: '2026-12-01T10:00:00',
        description: 'Check regional exam city intimation slip and roll number.',
      },
      {
        title: 'Tier 1 Examination Window',
        targetDate: '2026-12-15T10:00:00',
        description: 'All-India CBT exam for Assistant Audit Officer, Inspector & Central posts.',
      },
    ],
  },

  'banking': {
    examId: 'banking',
    examFullName: 'Banking PO / Clerk Prelims (IBPS & SBI)',
    conductingBody: 'Institute of Banking Personnel Selection',
    prepCycleStartDate: '2026-06-01T00:00:00',
    recommendedDailyQuestions: 55,
    criticalFocusSummary: 'Seating arrangements, Syllogisms, DI sets & Sectional Cutoff mastery',
    sessions: [
      {
        id: 'prelims',
        name: 'Probationary Officer Prelims',
        targetDate: '2026-11-28T09:00:00',
        isPrimary: true,
        notes: 'Strict 20-minute sectional timers per section (Reasoning, Quant, English).',
      },
      {
        id: 'mains',
        name: 'PO Mains & Descriptive Test',
        targetDate: '2027-01-16T09:00:00',
        notes: 'High-difficulty Mains paper with Financial & General Awareness.',
      },
    ],
    milestones: [
      {
        title: 'Sectional Speed Blitz',
        targetDate: '2026-11-05T09:00:00',
        description: 'Target 28+ attempts in Quant and 30+ attempts in Reasoning per mock.',
      },
      {
        title: 'Banking Prelims D-Day',
        targetDate: '2026-11-28T09:00:00',
        description: 'All-India CBT shift for Bank PO candidates.',
      },
    ],
  },

  'other': {
    examId: 'other',
    examFullName: 'State CETs, NDA & Foundation Entrance 2027',
    conductingBody: 'State Exam Boards / UPSC',
    prepCycleStartDate: '2026-05-01T00:00:00',
    recommendedDailyQuestions: 35,
    criticalFocusSummary: 'High-weightage concept clarity, PYQ accuracy & speed benchmarks',
    sessions: [
      {
        id: 'standard-target',
        name: 'Primary Entrance Exam Day',
        targetDate: '2027-02-18T09:00:00',
        isPrimary: true,
        notes: 'Customizable target examination date for State CETs, BITSAT or NDA.',
      },
    ],
    milestones: [
      {
        title: 'PYQ Chapter Mastery',
        targetDate: '2026-12-15T23:59:59',
        description: 'Complete 10-year previous questions for core science and aptitude topics.',
      },
      {
        title: 'Examination D-Day',
        targetDate: '2027-02-18T09:00:00',
        description: 'Target entrance test session.',
      },
    ],
  },
};

export interface CountdownTimeRemaining {
  totalSeconds: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  sundaysRemaining: number;
  percentElapsed: number; // 0 to 100
  urgencyLevel: 'critical' | 'high' | 'moderate' | 'standard';
  urgencyLabel: string;
  urgencyBadgeColor: string;
  isPast: boolean;
}

/**
 * Calculates real-time countdown details relative to the target date.
 */
export function calculateExamCountdown(
  targetDateStr: string,
  prepCycleStartDateStr: string,
  now: Date = new Date()
): CountdownTimeRemaining {
  const targetDate = new Date(targetDateStr);
  const prepStartDate = new Date(prepCycleStartDateStr);

  const diffMs = targetDate.getTime() - now.getTime();
  const totalSeconds = Math.max(0, Math.floor(diffMs / 1000));
  const isPast = diffMs <= 0;

  const days = Math.floor(totalSeconds / (3600 * 24));
  const hours = Math.floor((totalSeconds % (3600 * 24)) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  // Calculate Sundays remaining (a tangible metric competitive exam coaching emphasizes)
  let sundaysRemaining = 0;
  if (!isPast) {
    const tempDate = new Date(now.getTime());
    tempDate.setHours(0, 0, 0, 0);
    const endDate = new Date(targetDate.getTime());
    endDate.setHours(23, 59, 59, 999);

    while (tempDate <= endDate) {
      if (tempDate.getDay() === 0) {
        sundaysRemaining++;
      }
      tempDate.setDate(tempDate.getDate() + 1);
    }
  }

  // Calculate percentage of preparation cycle elapsed
  const totalCycleMs = Math.max(1, targetDate.getTime() - prepStartDate.getTime());
  const elapsedCycleMs = Math.max(0, now.getTime() - prepStartDate.getTime());
  const rawPercent = Math.min(100, Math.round((elapsedCycleMs / totalCycleMs) * 100));
  const percentElapsed = isNaN(rawPercent) ? 50 : Math.max(0, Math.min(100, rawPercent));

  // Determine Urgency Level
  let urgencyLevel: 'critical' | 'high' | 'moderate' | 'standard' = 'standard';
  let urgencyLabel = 'Strategic Phase';
  let urgencyBadgeColor = 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';

  if (days <= 30) {
    urgencyLevel = 'critical';
    urgencyLabel = '⚡ Final D-Day Sprint';
    urgencyBadgeColor = 'bg-rose-500/15 text-rose-400 border-rose-500/40 animate-pulse';
  } else if (days <= 75) {
    urgencyLevel = 'high';
    urgencyLabel = '🔥 Critical Acceleration';
    urgencyBadgeColor = 'bg-orange-500/15 text-orange-400 border-orange-500/40';
  } else if (days <= 150) {
    urgencyLevel = 'moderate';
    urgencyLabel = '⚡ High Gear Prep';
    urgencyBadgeColor = 'bg-amber-500/15 text-amber-400 border-amber-500/30';
  } else {
    urgencyLevel = 'standard';
    urgencyLabel = '🎯 Foundation & Mastery';
    urgencyBadgeColor = 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
  }

  return {
    totalSeconds,
    days,
    hours,
    minutes,
    seconds,
    sundaysRemaining,
    percentElapsed,
    urgencyLevel,
    urgencyLabel,
    urgencyBadgeColor,
    isPast,
  };
}
