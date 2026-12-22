export const ENGINEERING_LIFECYCLE_STAGES = [
  'Requirement Analysis',
  'Mechanical Design',
  'Electronics Development',
  'Embedded Software',
  'Robotics Integration',
  'Testing & Validation',
  'Deployment & Commissioning',
  'Final Handover',
] as const;

export const ROLES = {
  CEO: 'CEO',
  CTO: 'CTO',
  COO: 'COO',
  HR: 'HR',
  PROJECT_MANAGER: 'PROJECT_MANAGER',
  PROJECT_LEADER: 'PROJECT_LEADER',
  EMPLOYEE: 'EMPLOYEE',
  MENTOR: 'MENTOR',
  INTERN: 'INTERN',
  CLIENT: 'CLIENT',
  APPLICANT: 'APPLICANT',
} as const;

export const ADMIN_ROLES = [ROLES.CEO, ROLES.CTO, ROLES.COO, ROLES.HR];
export const FULL_PROJECT_ACCESS_ROLES = [ROLES.CEO, ROLES.CTO, ROLES.COO];

export const TASK_STATUSES = [
  'NOT_STARTED',
  'ASSIGNED',
  'IN_PROGRESS',
  'ON_HOLD',
  'SUBMITTED_FOR_REVIEW',
  'REVISION_REQUIRED',
  'APPROVED',
  'COMPLETED',
  'CANCELLED',
] as const;

export const COMPLETED_TASK_STATUSES = ['APPROVED', 'COMPLETED'];

export const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;

export const PROJECT_STATUSES = [
  'PLANNED',
  'IN_PROGRESS',
  'ON_HOLD',
  'COMPLETED',
  'ARCHIVED',
] as const;

export const ENQUIRY_STATUSES = [
  'NEW',
  'ASSIGNED',
  'CONTACTED',
  'DISCUSSION',
  'PROPOSAL_SENT',
  'ACCEPTED',
  'REJECTED',
  'PROJECT_CREATED',
] as const;

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  accountType: string;
  roles: string[];
  employeeCode?: string;
  designation?: string;
}

export function isExecutive(user: AuthUser): boolean {
  return user.roles.some((r) =>
    FULL_PROJECT_ACCESS_ROLES.includes(r as any),
  );
}

export function isAdminOrHr(user: AuthUser): boolean {
  return user.roles.some((r) => ADMIN_ROLES.includes(r as any));
}

export function sanitizeFolderName(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_').slice(0, 64);
}
