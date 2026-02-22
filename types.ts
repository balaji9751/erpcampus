
export enum UserRole {
  ADMIN = 'ADMIN',
  STAFF = 'STAFF',
  STUDENT = 'STUDENT',
  DRIVER = 'DRIVER'
}

export interface User {
  id: string;
  name: string;
  role: UserRole;
  avatar?: string;
  email: string;
  phone?: string;
  idCardUrl?: string;
  gender?: string;
  dob?: string;
  address?: string;
  department?: string;

  // Student Specific
  roll_number?: string;
  batch?: string;
  year?: string;
  semester?: number;
  cgpa?: number;
  arrears?: number;
  college_name?: string;
  college_code?: string;

  // Staff Specific
  employee_id?: string;
  designation?: string;
  salary?: number;
  qualification?: string;

  // Metrics
  attendance?: number;
  fees?: number;
}

export interface ExamResult {
  subject: string;
  marks: number;
  total: number;
  grade: string;
}

export interface TimetableEntry {
  day: string;
  slots: { time: string; subject: string; room: string }[];
}

export interface FeeInvoice {
  id: string;
  description: string;
  amount: number;
  paid_amount?: number; // Track partial payments
  dueDate: string;
  status: 'PAID' | 'PENDING' | 'OVERDUE' | 'PARTIAL';
}

export interface AttendanceRecord {
  date: string;
  status: 'PRESENT' | 'ABSENT' | 'LATE';
}

export interface DocumentFile {
  id: string;
  name: string;
  type: string;
  date: string;
  size: string;
  url?: string;
}

export interface ToDoItem {
  id: string;
  text: string;
  completed: boolean;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
}

export interface SalarySlip {
  month: string;
  basic: number;
  hra: number;
  allowances: number;
  deductions: number;
  netSalary: number;
  status: 'PAID' | 'PROCESSING';
}

export interface Lead {
  id: string;
  name: string;
  email: string;
  phone: string;
  course: string;
  message?: string;
  status: string;
  created_at: string;
}

// Extend Window interface for Razorpay
declare global {
  interface Window {
    Razorpay: any;
  }
}

// Mock Data
export const MOCK_STUDENT: User = {
  id: 'S001',
  name: 'Alex Rivera',
  role: UserRole.STUDENT,
  email: 'alex.rivera@campus-erp.com',
  phone: '+1 (555) 012-3456',
  avatar: 'https://picsum.photos/200/200?random=1',
  idCardUrl: 'https://placehold.co/600x400/orange/white?text=ID+Card+Front'
};

export const MOCK_STAFF: User = {
  id: 'T001',
  name: 'Prof. Sarah Jenkins',
  role: UserRole.STAFF,
  email: 's.jenkins@campus-erp.com',
  phone: '+1 (555) 987-6543',
  avatar: 'https://picsum.photos/200/200?random=2',
  idCardUrl: 'https://placehold.co/600x400/334155/white?text=Staff+ID'
};

export const MOCK_ADMIN: User = {
  id: 'A001',
  name: 'System Admin',
  role: UserRole.ADMIN,
  email: 'admin@campus-erp.com',
  avatar: 'https://picsum.photos/200/200?random=3'
};

// Transport Module Interfaces
export interface TransportRoute {
  id: string;
  route_name: string;
  bus_number: string;
  driver_name: string;
  driver_phone: string;
  stops: {
    name: string;
    lat: number;
    lng: number;
    time: string;
  }[];
}

export interface BusLocation {
  id: string;
  route_id: string;
  latitude: number;
  longitude: number;
  speed: number;
  heading: number;
  status: 'MOVING' | 'STOPPED' | 'APPROXIMATE' | 'OFFLINE';
  last_updated: string;
}
