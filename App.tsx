
import React, { useState, useEffect } from 'react';
import { User, UserRole, MOCK_ADMIN, MOCK_STAFF, MOCK_STUDENT, FeeInvoice, Lead } from './types';
import { Login } from './components/Login';
import { DriverApp } from './components/DriverApp';
import { NotificationTray } from './components/NotificationTray';
import { supabase, getSession, signOut } from './services/supabaseService';
import {
    AttendanceModule, DocumentsModule, ExamsModule, FeesModule, TimetableModule, MaterialsModule, StudentCommunicationModule,
    AdminStudentManager, AdminFeeManager, AdminLeadManager, ProfileModule, SettingsModule,
    AdminDashboardOverview, AdminStaffManager, AdminConfigurationModule, AdminFinanceModule, AdminReportModule, AnnouncementModule,
    AdminUserDirectory, AdminAnnouncementModule, AdminSettingsModule, AdminSecurityModule,
    StaffDashboardOverview, StaffAcademicManager, StaffResourceManager, StaffSalaryModule, StaffDailyTimetableManager, StaffCommunicationModule, StaffStudentDocumentsManager
} from './components/Modules';
import { AdminTransportManager } from './components/modules/AdminTransportManager';
import { DriverDashboard } from './components/modules/DriverDashboard';
import { StudentTransportModule } from './components/modules/StudentTransportModule';
import {
    LayoutDashboard, Calendar, FileText, CreditCard,
    GraduationCap, LogOut, Menu, UserCircle, Bell, Settings,
    Users, Activity, DollarSign, BookOpen, CheckSquare, Server, AlertCircle, FileClock,
    UserCheck, Briefcase, FileUp, Loader2, MessageSquare, Search, Shield, Bus, Navigation
} from 'lucide-react';

// --- MAIN APP COMPONENT ---
export default function App() {
    const [currentUser, setCurrentUser] = useState<User | null>(null);
    const [activeModule, setActiveModule] = useState<string>('dashboard');
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [loading, setLoading] = useState(true);

    // Check for active session and theme on mount
    useEffect(() => {
        // Theme initialization
        const savedTheme = localStorage.getItem('theme') || 'light';
        if (savedTheme === 'dark' || (savedTheme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
            document.documentElement.classList.add('dark');
        } else {
            document.documentElement.classList.remove('dark');
        }

        const checkSession = async () => {
            try {
                const session = await getSession();
                if (session) {
                    // Fetch user profile
                    const { data: profile, error } = await supabase
                        .from('profiles')
                        .select('*')
                        .eq('id', session.user.id)
                        .single();

                    if (profile && !error) {
                        let extendedData: any = {};

                        // Fetch role-specific data
                        if (profile.role === UserRole.STUDENT) {
                            const { data: studentData } = await supabase
                                .from('students')
                                .select('*')
                                .eq('profile_id', profile.id)
                                .single();
                            if (studentData) {
                                extendedData = {
                                    ...studentData,
                                    idCardUrl: studentData.id_card_url // Map DB column to Frontend prop
                                };
                            }
                        } else if (profile.role === UserRole.STAFF) {
                            const { data: staffData } = await supabase
                                .from('staff')
                                .select('*')
                                .eq('profile_id', profile.id)
                                .single();
                            if (staffData) {
                                extendedData = {
                                    ...staffData,
                                    idCardUrl: staffData.id_card_url // Map DB column to Frontend prop
                                };
                            }
                        }

                        setCurrentUser({
                            ...profile, // Include all fields from profiles (transport_route_id, etc.)
                            ...extendedData,
                            id: profile.id,
                            name: profile.name,
                            email: profile.email,
                            role: profile.role as UserRole,
                            phone: profile.phone,
                            avatar: profile.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(profile.name)}&background=random`,
                            roll_number: profile.role === UserRole.STUDENT ? (extendedData.roll_number || profile.student_id) : undefined,
                            employee_id: profile.role === UserRole.STAFF ? (extendedData.employee_id || profile.staff_id) : undefined,
                        } as User);
                    }
                }
            } catch (err) {
                console.error('Session check failed:', err);
            } finally {
                setLoading(false);
            }
        };

        checkSession();
    }, []);

    // -- STATE MANAGEMENT --
    const [students, setStudents] = useState<User[]>([]);
    const [staff, setStaff] = useState<User[]>([]);

    const [invoices, setInvoices] = useState<FeeInvoice[]>([]);

    const [leads, setLeads] = useState<Lead[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [isNotificationTrayOpen, setIsNotificationTrayOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [isSearchOpen, setIsSearchOpen] = useState(false);

    useEffect(() => {
        if (currentUser) {
            fetchInvoices();
            if (currentUser.role === UserRole.ADMIN) {
                fetchStudents();
                fetchStaff();
                fetchLeads();
            }
            if (currentUser.role === UserRole.STUDENT || currentUser.role === UserRole.STAFF) {
                fetchUnreadMessages();

                // Real-time unread count synchronization
                const channel = supabase
                    .channel('global-unread-count')
                    .on(
                        'postgres_changes',
                        {
                            event: '*',
                            schema: 'public',
                            table: 'messages',
                            filter: `receiver_id=eq.${currentUser.id}`
                        },
                        () => {
                            fetchUnreadMessages();
                        }
                    )
                    .subscribe();

                return () => {
                    supabase.removeChannel(channel);
                };
            }
        }
    }, [currentUser]);

    const fetchStudents = async () => {
        try {
            const { data, error } = await supabase
                .from('profiles')
                .select('*, students(*)')
                .eq('role', 'STUDENT');

            if (error) throw error;

            // Fetch metrics for all students
            const studentIds = data?.map(p => p.id) || [];

            const { data: allAttendance } = await supabase
                .from('attendance')
                .select('profile_id, status')
                .in('profile_id', studentIds);

            const { data: rpcDates } = await supabase.rpc('get_working_days');
            const totalWorkingDays = rpcDates?.length || 0;

            const { data: allInvoices } = await supabase
                .from('fee_invoices')
                .select('student_id, amount, paid_amount, status')
                .in('student_id', studentIds);

            const studentsList: User[] = (data || []).map(profile => {
                const studentData = profile.students?.[0] || {};

                // Calculate Attendance
                const studentAttendance = allAttendance?.filter(a => a.profile_id === profile.id) || [];
                const presentDays = studentAttendance.filter(a => a.status === 'PRESENT').length;
                const attPercent = totalWorkingDays > 0 ? (presentDays / totalWorkingDays) * 100 : 0;

                // Calculate Fees
                const studentInvoices = allInvoices?.filter(inv => inv.student_id === profile.id) || [];
                const totalFees = studentInvoices.reduce((sum, inv) => sum + parseFloat(inv.amount), 0);
                const paidFees = studentInvoices.reduce((sum, inv) => sum + (inv.status === 'PAID' ? parseFloat(inv.amount) : parseFloat(inv.paid_amount || 0)), 0);
                const feePercent = totalFees > 0 ? (paidFees / totalFees) * 100 : 0;

                return {
                    id: profile.id,
                    name: profile.name,
                    email: profile.email,
                    role: profile.role as UserRole,
                    phone: profile.phone,
                    avatar: profile.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(profile.name)}&background=random`,
                    roll_number: studentData.roll_number || profile.student_id,
                    department: studentData.department || profile.department,
                    year: studentData.branch || profile.branch,
                    semester: studentData.semester,
                    attendance: Math.round(attPercent),
                    fees: Math.round(feePercent)
                };
            });

            setStudents(studentsList);
        } catch (err) {
            console.error('Error fetching students:', err);
        }
    };

    const fetchStaff = async () => {
        try {
            // 1. Fetch Profiles
            const { data: profiles, error: profileError } = await supabase
                .from('profiles')
                .select('*')
                .eq('role', 'STAFF');

            if (profileError) throw profileError;

            // 2. Fetch All Staff Records (Try Secure RPC first, then fallback to direct select)
            let staffRecords: any[] = [];

            const { data: rpcData, error: rpcError } = await supabase.rpc('get_all_staff_secure');
            if (!rpcError && rpcData) {
                staffRecords = rpcData;
            } else {
                // Fallback to direct select (works if global RLS fix is applied)
                const { data: directData } = await supabase.from('staff').select('*');
                staffRecords = directData || [];
            }

            const staffList: User[] = (profiles || []).map(profile => {
                const staffData = staffRecords.find((s: any) => s.profile_id === profile.id) || {};
                return {
                    id: profile.id,
                    name: profile.name,
                    email: profile.email,
                    role: profile.role as UserRole,
                    phone: profile.phone,
                    avatar: profile.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(profile.name)}&background=random`,
                    employee_id: staffData.employee_id,
                    designation: staffData.designation,
                    department: staffData.department
                };
            });

            setStaff(staffList);
        } catch (err) {
            console.error('Error fetching staff:', err);
        }
    };

    const fetchInvoices = async () => {
        try {
            let query = supabase.from('fee_invoices').select('*');

            if (currentUser?.role === UserRole.STUDENT) {
                query = query.eq('student_id', currentUser.id);
            }

            const { data, error } = await query.order('created_at', { ascending: false });

            if (error) throw error;

            const invoicesList: FeeInvoice[] = (data || []).map(inv => ({
                id: inv.id,
                description: inv.description,
                amount: parseFloat(inv.amount),
                paid_amount: inv.paid_amount ? parseFloat(inv.paid_amount) : 0,
                dueDate: inv.due_date,
                status: inv.status as 'PAID' | 'PENDING' | 'OVERDUE' | 'PARTIAL'
            }));

            setInvoices(invoicesList);
        } catch (err) {
            console.error('Error fetching invoices:', err);
        }
    };

    const fetchLeads = async () => {
        try {
            const { data, error } = await supabase
                .from('leads')
                .select('*')
                .order('created_at', { ascending: false });

            if (error) throw error;
            setLeads(data || []);
        } catch (err) {
            console.error('Error fetching leads:', err);
        }
    };

    const fetchUnreadMessages = async () => {
        if (!currentUser) return;
        try {
            const { count, error } = await supabase
                .from('messages')
                .select('*', { count: 'exact', head: true })
                .eq('receiver_id', currentUser.id)
                .eq('is_read', false);

            if (error) throw error;
            setUnreadCount(count || 0);
        } catch (err) {
            console.error('Error fetching unread count:', err);
        }
    };

    const handleDeleteLead = async (id: string) => {
        try {
            const { error } = await supabase.from('leads').delete().eq('id', id);
            if (error) throw error;
            setLeads(prev => prev.filter(l => l.id !== id));
        } catch (err) {
            console.error('Error deleting lead:', err);
        }
    };

    const handleUpdateLeadStatus = async (id: string, status: string) => {
        try {
            const { error } = await supabase.from('leads').update({ status }).eq('id', id);
            if (error) throw error;
            setLeads(prev => prev.map(l => l.id === id ? { ...l, status } : l));
        } catch (err) {
            console.error('Error updating status:', err);
        }
    };

    // -- HANDLERS --
    const handleLogin = (user: User) => {
        setCurrentUser(user);
        setActiveModule('dashboard');
    };

    const handleLogout = async () => {
        await signOut();
        setCurrentUser(null);
        setSidebarOpen(false);
    };

    const handleInvoicePayment = async (id: string, amount: number) => {
        try {
            const currentInv = invoices.find(i => i.id === id);
            if (!currentInv) return;

            const existingPaid = currentInv.paid_amount || 0;
            const newPaidTotal = existingPaid + amount;
            let newStatus = currentInv.status;

            if (newPaidTotal >= currentInv.amount - 1) { // Allowing small float margin
                newStatus = 'PAID';
            } else {
                newStatus = 'PARTIAL';
            }

            const { error } = await supabase
                .from('fee_invoices')
                .update({
                    status: newStatus,
                    paid_amount: newPaidTotal,
                    paid_at: new Date().toISOString()
                })
                .eq('id', id);

            if (error) throw error;
            setInvoices(prev => prev.map(inv => inv.id === id ? { ...inv, status: newStatus as any, paid_amount: newPaidTotal } : inv));
        } catch (err) {
            console.error('Error paying invoice:', err);
        }
    };

    const handleInvoiceUpload = async (invoice: FeeInvoice) => {
        try {
            // In a real scenario, we might want to create invoices for ALL students
            // For now, let's just insert one or handle as needed
            // The AdminFeeManager generates a local mock ID, we let DB handle it or use it
            const { data, error } = await supabase
                .from('fee_invoices')
                .insert(students.map(student => ({
                    student_id: student.id,
                    invoice_number: `INV-${Date.now()}-${student.id.slice(0, 4)}`,
                    description: invoice.description,
                    amount: invoice.amount,
                    due_date: invoice.dueDate,
                    status: 'PENDING'
                })))
                .select();

            if (error) throw error;
            fetchInvoices();
        } catch (err) {
            console.error('Error uploading invoices:', err);
        }
    };

    const handleDeleteStudent = async (id: string) => {
        try {
            // Delete from auth.users also? Usually we just delete profile or mark as inactive
            // But here the users are in 'profiles' table which cascades or we handle manually
            const { error } = await supabase.from('profiles').delete().eq('id', id);
            if (error) throw error;
            setStudents(prev => prev.filter(s => s.id !== id));
        } catch (err) {
            console.error('Error deleting student:', err);
        }
    };

    const handleUpdateUser = (updatedUser: User) => {
        setCurrentUser(updatedUser);
    };

    // -- DYNAMIC MENU GENERATION --
    const getMenuItems = () => {
        const common = [{ id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={20} /> }];

        if (currentUser?.role === UserRole.ADMIN) {
            return [
                ...common,
                { id: 'admin-students', label: 'Student Management', icon: <Users size={20} /> },
                { id: 'admin-staff', label: 'Staff Management', icon: <UserCircle size={20} /> },
                { id: 'admin-users', label: 'User Directory', icon: <Users size={20} /> },
                { id: 'admin-leads', label: 'Prospective Leads', icon: <Briefcase size={20} /> },
                { id: 'admin-finance', label: 'Finance & Payroll', icon: <DollarSign size={20} /> },
                { id: 'admin-reports', label: 'Reports Center', icon: <FileText size={20} /> },
                { id: 'admin-messages', label: 'Announcements', icon: <Bell size={20} /> },
                { id: 'admin-security', label: 'Security Center', icon: <Shield size={20} /> },
                { id: 'admin-transport', label: 'Transport Manager', icon: <Bus size={20} /> },
                { id: 'driver-console', label: 'Driver Console', icon: <Navigation size={20} /> },
                { id: 'admin-config', label: 'Configuration', icon: <Settings size={20} /> },
            ];
        } else if (currentUser?.role === UserRole.STAFF) {
            return [
                ...common,
                { id: 'staff-academics', label: 'Student Mgmt & Marks', icon: <GraduationCap size={20} /> },
                { id: 'staff-documents', label: 'Student Documents', icon: <FileText size={20} /> },
                { id: 'staff-resources', label: 'Resource Uploads', icon: <FileUp size={20} /> },
                { id: 'staff-timetable', label: 'Daily Timetable', icon: <Calendar size={20} /> },
                { id: 'staff-finance', label: 'Salary & Finance', icon: <Briefcase size={20} /> },
                { id: 'staff-communicate', label: 'Communicate', icon: <MessageSquare size={20} /> },
                { id: 'staff-announcements', label: 'Announcements', icon: <Bell size={20} /> },
                // Show Driver Console only if designation is 'Driver'
                ...(currentUser.designation === 'Driver'
                    ? [{ id: 'driver-console', label: 'Driver Console', icon: <Bus size={20} /> }]
                    : [{ id: 'staff-transport', label: 'Track Bus', icon: <Navigation size={20} /> }]
                ),
                { id: 'profile', label: 'My Profile', icon: <UserCircle size={20} /> },
                { id: 'attendance', label: 'Attendance Scanner', icon: <Calendar size={20} /> },
            ];
        } else {
            // Student
            return [
                ...common,
                { id: 'profile', label: 'My Profile', icon: <UserCircle size={20} /> },
                { id: 'attendance', label: 'Attendance', icon: <Calendar size={20} /> },
                { id: 'timetable', label: 'Timetable', icon: <ClockIcon /> },
                { id: 'exams', label: 'Exam Results', icon: <GraduationCap size={20} /> },
                { id: 'materials', label: 'Study Materials', icon: <BookOpen size={20} /> },
                { id: 'communicate', label: 'Communicate', icon: <MessageSquare size={20} /> },
                { id: 'student-transport', label: 'Campus Commute', icon: <Bus size={20} /> },
                { id: 'fees', label: 'Fees & Payments', icon: <CreditCard size={20} /> },
                { id: 'documents', label: 'My Documents', icon: <FileText size={20} /> },
                { id: 'announcements', label: 'Announcements', icon: <Bell size={20} /> },
            ];
        }
    };

    // Helper for custom icon
    function ClockIcon() { return <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>; }

    if (loading) {
        return (
            <div className="flex h-screen items-center justify-center bg-slate-50">
                <div className="flex flex-col items-center gap-4">
                    <Loader2 className="h-10 w-10 animate-spin text-orange-500" />
                    <p className="text-slate-500 font-medium animate-pulse">Loading Campus-ERP...</p>
                </div>
            </div>
        );
    }

    if (!currentUser) {
        return (
            <>
                <Login
                    onLogin={handleLogin}
                />
            </>
        );
    }

    // Separate simplified dashboard for Drivers
    if (currentUser.role === UserRole.DRIVER) {
        return <DriverApp user={currentUser} onLogout={handleLogout} />;
    }

    const menuItems = getMenuItems();

    return (
        <div className="flex h-screen bg-slate-50 dark:bg-slate-900 overflow-hidden text-slate-900 dark:text-slate-100 transition-colors duration-300">
            {/* Sidebar Mobile Overlay */}
            {sidebarOpen && (
                <div
                    className="fixed inset-0 bg-slate-900/60 z-[9998] md:hidden backdrop-blur-sm transition-opacity duration-300 animate-in fade-in"
                    onClick={() => setSidebarOpen(false)}
                />
            )}

            {/* Sidebar */}
            <aside className={`
        fixed md:relative z-[9999] h-full w-72 bg-slate-900 text-white transition-transform duration-300 ease-in-out flex flex-col
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
      `}>
                <div className="p-6 flex items-center gap-3 border-b border-slate-800">
                    <div className="w-8 h-8 bg-orange-500 rounded-lg flex items-center justify-center font-bold text-white">E</div>
                    <span className="font-bold text-lg tracking-wide">Campus-ERP</span>
                </div>

                <div className="p-6">
                    <div className="flex items-center gap-3 mb-8">
                        <img src={currentUser.avatar} alt="User" className="w-10 h-10 rounded-full border-2 border-orange-500 object-cover" />
                        <div className="overflow-hidden">
                            <p className="text-sm font-semibold truncate">{currentUser.name}</p>
                            <p className="text-[10px] text-slate-400 capitalize flex items-center gap-1">
                                {currentUser.role.toLowerCase()}
                                <span className="w-1 h-1 rounded-full bg-slate-600"></span>
                                <span className="truncate">{currentUser.role === UserRole.STAFF ? currentUser.employee_id : currentUser.roll_number}</span>
                            </p>
                        </div>
                    </div>

                    <nav className="space-y-1">
                        {menuItems.map((item) => (
                            <button
                                key={item.id}
                                onClick={() => { setActiveModule(item.id); setSidebarOpen(false); }}
                                className={`w-full flex items-center gap-3 px-4 py-3 text-sm font-medium rounded-xl transition-all relative ${activeModule === item.id
                                    ? 'bg-orange-500 text-white shadow-lg shadow-orange-900/20'
                                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                                    }`}
                            >
                                {item.icon}
                                {item.label}
                                {['communicate', 'staff-communicate'].includes(item.id) && unreadCount > 0 && (
                                    <span className="absolute right-3 top-1/2 -translate-y-1/2 bg-red-500 text-white text-[10px] font-bold rounded-full w-5 h-5 flex items-center justify-center">
                                        {unreadCount > 9 ? '9+' : unreadCount}
                                    </span>
                                )}
                            </button>
                        ))}
                    </nav>
                </div>

                <div className="mt-auto p-6 border-t border-slate-800">
                    <button
                        onClick={handleLogout}
                        className="flex items-center gap-2 text-slate-400 hover:text-red-400 text-sm font-medium transition-colors"
                    >
                        <LogOut size={18} /> Logout
                    </button>
                </div>
            </aside>

            {/* Main Content */}
            <main className="flex-1 flex flex-col h-full overflow-hidden relative">
                {/* Top Header */}
                <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 h-16 flex items-center justify-between px-6 z-10 transition-colors">
                    <button
                        className="md:hidden text-slate-600 dark:text-slate-400 hover:text-orange-500"
                        onClick={() => setSidebarOpen(true)}
                    >
                        <Menu size={24} />
                    </button>
                    <div className="flex items-center gap-4 ml-auto relative">
                        {/* Universal Search */}
                        <div className="hidden md:flex items-center relative group">
                            <Search className={`absolute left-3 transition-colors ${isSearchOpen ? 'text-orange-500' : 'text-slate-400 dark:text-slate-500'}`} size={18} />
                            <input
                                type="text"
                                placeholder="Universal Search..."
                                value={searchQuery}
                                onChange={(e) => { setSearchQuery(e.target.value); setIsSearchOpen(e.target.value.length > 0); }}
                                onFocus={() => setIsSearchOpen(searchQuery.length > 0)}
                                className="pl-10 pr-4 py-2 bg-slate-100 dark:bg-slate-800 border-none rounded-xl text-sm dark:text-slate-200 focus:ring-2 focus:ring-orange-500/20 w-48 lg:w-64 outline-none transition-all"
                            />

                            {isSearchOpen && (
                                <div className="absolute top-12 left-0 right-0 bg-white dark:bg-slate-800 rounded-2xl shadow-2xl border border-slate-100 dark:border-slate-700 p-2 z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
                                    <div className="px-3 py-2 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest border-b border-slate-50 dark:border-slate-700 mb-1">Search Results</div>
                                    <div className="max-h-64 overflow-y-auto">
                                        {/* Filter dynamic menu items */}
                                        {getMenuItems().filter(item => item.label.toLowerCase().includes(searchQuery.toLowerCase())).map(item => (
                                            <button
                                                key={item.id}
                                                onClick={() => { setActiveModule(item.id); setIsSearchOpen(false); setSearchQuery(''); }}
                                                className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-700/50 rounded-xl transition-colors text-left"
                                            >
                                                <div className="p-1.5 bg-slate-100 dark:bg-slate-700 rounded-lg text-slate-500 dark:text-slate-400">{item.icon}</div>
                                                <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{item.label}</span>
                                            </button>
                                        ))}
                                        {/* Filter Students & Staff */}
                                        {[...students, ...staff].filter(u => u.name.toLowerCase().includes(searchQuery.toLowerCase()) || u.email.toLowerCase().includes(searchQuery.toLowerCase())).map(u => (
                                            <button
                                                key={u.id}
                                                onClick={() => {
                                                    setActiveModule(u.role === 'STUDENT' ? 'admin-students' : 'admin-staff');
                                                    setIsSearchOpen(false);
                                                    setSearchQuery('');
                                                }}
                                                className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-700/50 rounded-xl transition-colors text-left"
                                            >
                                                <div className={`w-8 h-8 ${u.role === 'STUDENT' ? 'bg-orange-100 text-orange-600' : 'bg-purple-100 text-purple-600'} rounded-lg flex items-center justify-center text-xs font-bold uppercase`}>{u.name.charAt(0)}</div>
                                                <div>
                                                    <p className="text-sm font-semibold text-slate-700">{u.name}</p>
                                                    <p className="text-[10px] text-slate-500">{u.role} {u.department ? `• ${u.department}` : ''}</p>
                                                </div>
                                            </button>
                                        ))}
                                        {/* No results */}
                                        {getMenuItems().filter(item => item.label.toLowerCase().includes(searchQuery.toLowerCase())).length === 0 &&
                                            students.filter(s => s.name.toLowerCase().includes(searchQuery.toLowerCase())).length === 0 && (
                                                <div className="p-8 text-center bg-slate-50/50 dark:bg-slate-900/50 rounded-xl">
                                                    <p className="text-xs text-slate-400 dark:text-slate-500 font-medium italic">No results found for "{searchQuery}"</p>
                                                </div>
                                            )}
                                    </div>
                                </div>
                            )}
                        </div>

                        <button
                            className={`p-2 transition-colors relative rounded-xl ${isNotificationTrayOpen ? 'bg-orange-50 dark:bg-orange-500/10 text-orange-600' : 'text-slate-400 dark:text-slate-500 hover:text-orange-500 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
                            onClick={() => setIsNotificationTrayOpen(!isNotificationTrayOpen)}
                        >
                            <Bell size={20} />
                            {unreadCount > 0 && <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full border-2 border-white animate-pulse"></span>}
                        </button>

                        <NotificationTray
                            userId={currentUser.id}
                            isOpen={isNotificationTrayOpen}
                            onClose={() => setIsNotificationTrayOpen(false)}
                        />

                        <button
                            className={`p-2 transition-colors rounded-xl ${activeModule === 'settings' ? 'bg-orange-50 dark:bg-orange-500/10 text-orange-600' : 'text-slate-400 dark:text-slate-500 hover:text-orange-500 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
                            onClick={() => setActiveModule('settings')}
                        >
                            <Settings size={20} />
                        </button>
                    </div>
                </header>

                {/* Sidebar Overlay for Mobile Search and Menus */}
                {isSearchOpen && <div className="fixed inset-0 z-40 bg-transparent" onClick={() => setIsSearchOpen(false)}></div>}

                {/* Scrollable Content Area */}
                <div className="flex-1 overflow-y-auto p-4 md:p-10 scroll-smooth">
                    <div className="max-w-6xl mx-auto space-y-6">

                        {/* Header for the current view */}
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                            <div>
                                <h2 className="text-2xl font-bold text-slate-900 capitalize">{activeModule.replace(/-/g, ' ')}</h2>
                                <p className="text-slate-500 text-sm">Manage your {activeModule.replace(/-/g, ' ')} details here.</p>
                            </div>
                            <div className="text-right hidden md:block">
                                <p className="text-sm font-semibold text-slate-900">{new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
                            </div>
                        </div>

                        {/* View Switcher */}
                        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                            {/* Common Views */}
                            {activeModule === 'dashboard' && <DashboardOverview user={currentUser} invoices={invoices} students={students} leads={leads} />}
                            {activeModule === 'profile' && <ProfileModule user={currentUser} onUpdate={handleUpdateUser} />}
                            {activeModule === 'timetable' && <TimetableModule />}
                            {(activeModule === 'announcements' || activeModule === 'staff-announcements') && <AnnouncementModule userId={currentUser.id} />}

                            {/* Student Views */}
                            {activeModule === 'attendance' && <AttendanceModule userRole={currentUser.role} />}
                            {activeModule === 'exams' && <ExamsModule user={currentUser} />}
                            {activeModule === 'materials' && <MaterialsModule />}
                            {activeModule === 'fees' && <FeesModule invoices={invoices} onPay={handleInvoicePayment} user={currentUser} />}
                            {activeModule === 'documents' && <DocumentsModule user={currentUser} />}
                            {activeModule === 'communicate' && <StudentCommunicationModule user={currentUser} />}
                            {activeModule === 'settings' && <SettingsModule user={currentUser} />}

                            {/* Admin Views */}
                            {activeModule === 'admin-students' && <AdminStudentManager students={students} onDeleteStudent={handleDeleteStudent} />}
                            {activeModule === 'admin-staff' && <AdminStaffManager students={students} staff={staff} />}
                            {activeModule === 'admin-users' && <AdminUserDirectory />}
                            {activeModule === 'admin-messages' && <AdminAnnouncementModule />}
                            {activeModule === 'admin-leads' && <AdminLeadManager leads={leads} onDeleteLead={handleDeleteLead} onUpdateStatus={handleUpdateLeadStatus} />}
                            {activeModule === 'admin-finance' && <AdminFinanceModule />}
                            {activeModule === 'admin-reports' && <AdminReportModule />}
                            {activeModule === 'admin-settings' && <AdminSettingsModule />}
                            {activeModule === 'admin-security' && <AdminSecurityModule />}
                            {activeModule === 'admin-config' && <AdminConfigurationModule />}
                            {activeModule === 'admin-transport' && <AdminTransportManager />}

                            {/* Staff Views */}
                            {activeModule === 'staff-academics' && <StaffAcademicManager />}
                            {activeModule === 'staff-documents' && <StaffStudentDocumentsManager />}
                            {activeModule === 'staff-resources' && <StaffResourceManager />}
                            {activeModule === 'staff-timetable' && <StaffDailyTimetableManager />}
                            {activeModule === 'staff-finance' && <StaffSalaryModule />}
                            {activeModule === 'staff-communicate' && <StaffCommunicationModule currentUser={currentUser} />}
                            {activeModule === 'driver-console' && <DriverDashboard />}
                            {activeModule === 'staff-transport' && <StudentTransportModule user={currentUser} />}

                            {/* Student Transport */}
                            {activeModule === 'student-transport' && <StudentTransportModule user={currentUser} />}
                        </div>
                    </div>

                    {/* Footer Space */}
                    <div className="h-20"></div>
                </div>

            </main>
        </div>
    );
}

// --- DASHBOARD OVERVIEWS ---



const StudentDashboard = ({ user, invoices }: { user: User, invoices: FeeInvoice[] }) => {
    const [semExams, setSemExams] = useState<any[]>([]);
    const [loadingExams, setLoadingExams] = useState(true);

    const [attendanceStats, setAttendanceStats] = useState({ percentage: 0, presentCount: 0, totalDays: 0, history: [] as any[] });

    // Fetch real semester exam schedules from Supabase
    useEffect(() => {
        const fetchSemesterExams = async () => {
            try {
                const { data, error } = await supabase
                    .from('exam_schedules')
                    .select('*')
                    .eq('exam_type', 'Semester')
                    .order('exam_date', { ascending: true });

                if (!error) setSemExams(data || []);
            } catch (err) {
                console.error('Error fetching semester exams:', err);
            } finally {
                setLoadingExams(false);
            }
        };

        const fetchAttendanceStats = async () => {
            try {
                // 1. Get all distinct working days (any day where at least one student marked attendance)
                // Use RPC to bypass RLS for global count, fallback to local query if RPC not yet deployed
                let uniqueDates: string[] = [];
                const { data: rpcDates, error: rpcError } = await supabase.rpc('get_working_days');

                if (!rpcError && rpcDates) {
                    uniqueDates = rpcDates.map((d: any) => d.date);
                } else {
                    // Fallback: This only counts days the student was present due to RLS
                    const { data: allAtt } = await supabase.from('attendance').select('date');
                    uniqueDates = [...new Set(allAtt?.map(a => a.date) || [])];
                }

                const totalWorkingDays = uniqueDates.length;

                // 2. Get this student's specific attendance
                const { data: studentAtt } = await supabase
                    .from('attendance')
                    .select('date, status')
                    .eq('profile_id', user.id);

                const presentCount = studentAtt?.filter(a => a.status === 'PRESENT').length || 0;
                const percentage = totalWorkingDays > 0 ? (presentCount / totalWorkingDays) * 100 : 0;

                // 3. Get last 5 days for heatmap
                // Sort unique dates and get last 5
                const sortedDates = uniqueDates.sort((a, b) => new Date(b).getTime() - new Date(a).getTime()).slice(0, 5).reverse();
                const history = sortedDates.map(date => ({
                    date,
                    present: studentAtt?.some(a => a.date === date && a.status === 'PRESENT')
                }));

                setAttendanceStats({
                    percentage: Math.round(percentage),
                    presentCount,
                    totalDays: totalWorkingDays,
                    history
                });
            } catch (err) {
                console.error('Error fetching attendance stats:', err);
            }
        };

        fetchSemesterExams();
        fetchAttendanceStats();
    }, [user.id]);

    // Calculate exam status
    const getExamStatus = (date: string) => {
        if (!date) return { label: 'Not Set', color: 'bg-slate-100 text-slate-500' };
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const examDate = new Date(date);
        examDate.setHours(0, 0, 0, 0);

        if (examDate < today) return { label: 'Completed', color: 'bg-green-100 text-green-700' };
        if (examDate.getTime() === today.getTime()) return { label: 'Today', color: 'bg-orange-100 text-orange-700 animate-pulse' };
        return { label: 'Upcoming', color: 'bg-blue-100 text-blue-700' };
    };

    // Calculations
    const paidAmount = invoices.reduce((sum, i) => sum + (i.status === 'PAID' ? i.amount : (i.paid_amount || 0)), 0);
    const pendingAmount = invoices.reduce((sum, i) => sum + (i.amount - (i.status === 'PAID' ? i.amount : (i.paid_amount || 0))), 0);

    // Mock Data for Specific Request
    const cgpa = 8.7;
    const arrears = 0;
    const attendance = attendanceStats.percentage;

    return (
        <div className="space-y-6">
            {/* Welcome Banner */}
            <div className="bg-gradient-to-r from-orange-500 to-orange-600 rounded-2xl p-8 text-white shadow-xl relative overflow-hidden">
                <div className="relative z-10">
                    <h3 className="text-3xl font-bold mb-2">Welcome Back, {user.name}!</h3>
                    <p className="opacity-90 max-w-2xl">
                        You have <span className="font-bold text-white bg-white/20 px-2 rounded-md mx-1">{arrears} Arrears</span>.
                        Your current CGPA is <span className="font-bold text-white bg-white/20 px-2 rounded-md mx-1">{cgpa}</span>.
                    </p>
                </div>
                <div className="absolute right-0 bottom-0 opacity-10 transform translate-x-10 translate-y-10">
                    <GraduationCap size={200} />
                </div>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {/* Attendance */}
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 group hover:shadow-md transition-all">
                    <div className="flex justify-between items-start mb-4">
                        <div className="p-3 bg-blue-50 text-blue-600 rounded-xl group-hover:bg-blue-600 group-hover:text-white transition-colors"><Calendar size={24} /></div>
                        {attendance >= 75 ? (
                            <span className="text-[10px] font-black bg-green-100 text-green-700 px-2 py-0.5 rounded uppercase tracking-tighter">Good Record</span>
                        ) : (
                            <span className="text-[10px] font-black bg-red-100 text-red-600 px-2 py-0.5 rounded animate-pulse uppercase tracking-tighter">Critical</span>
                        )}
                    </div>
                    <div className="flex items-end justify-between mb-4">
                        <div>
                            <h4 className="text-3xl font-black text-slate-900 leading-none">{attendance}%</h4>
                            <p className="text-xs text-slate-500 font-bold mt-1">Registry Record</p>
                        </div>
                        <div className="flex gap-1 items-end h-6">
                            {attendanceStats.history.map((h, i) => (
                                <div
                                    key={i}
                                    className={`w-1.5 rounded-full transition-all ${h.present ? 'bg-green-500 h-6' : 'bg-slate-100 h-3'}`}
                                    title={`${h.date}: ${h.present ? 'Present' : 'Absent'}`}
                                />
                            ))}
                        </div>
                    </div>
                    <div className="pt-4 border-t border-slate-100">
                        <div className="flex justify-between items-center mb-1">
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Attendance</span>
                            <span className="text-xs font-black text-blue-600">{attendanceStats.presentCount} / {attendanceStats.totalDays}</span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                                className={`h-full rounded-full transition-all duration-1000 ${attendance < 75 ? 'bg-red-500' : 'bg-blue-500'}`}
                                style={{ width: `${attendance}%` }}
                            />
                        </div>
                        <p className="text-[9px] text-slate-400 mt-2 font-black uppercase tracking-tighter">
                            {attendanceStats.presentCount} DAYS PRESENT / {attendanceStats.totalDays} WORKING DAYS
                        </p>
                    </div>
                </div>

                {/* CGPA */}
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
                    <div className="flex justify-between items-start mb-4">
                        <div className="p-3 bg-purple-50 text-purple-600 rounded-xl"><GraduationCap size={24} /></div>
                        <span className="text-xs font-bold bg-purple-100 text-purple-700 px-2 py-1 rounded">Excellent</span>
                    </div>
                    <h4 className="text-2xl font-bold text-slate-900">{cgpa}</h4>
                    <p className="text-sm text-slate-500">Overall CGPA</p>
                </div>

                {/* Total Fees */}
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
                    <div className="flex justify-between items-start mb-4">
                        <div className="p-3 bg-orange-50 text-orange-600 rounded-xl"><DollarSign size={24} /></div>
                        <span className="text-xs font-bold bg-orange-100 text-orange-700 px-2 py-1 rounded">Annual</span>
                    </div>
                    <h4 className="text-2xl font-bold text-slate-900">₹{(paidAmount + pendingAmount).toLocaleString()}</h4>
                    <p className="text-sm text-slate-500">Total Course Fees</p>
                </div>

                {/* Fees Paid */}
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
                    <div className="flex justify-between items-start mb-4">
                        <div className="p-3 bg-green-50 text-green-600 rounded-xl"><CheckSquare size={24} /></div>
                        <span className="text-xs font-bold bg-slate-100 text-slate-600 px-2 py-1 rounded">Settled</span>
                    </div>
                    <h4 className="text-2xl font-bold text-slate-900">₹{paidAmount.toLocaleString()}</h4>
                    <p className="text-sm text-slate-500">Fees Paid</p>
                </div>

                {/* Fees Pending */}
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
                    <div className="flex justify-between items-start mb-4">
                        <div className="p-3 bg-red-50 text-red-600 rounded-xl"><AlertCircle size={24} /></div>
                        {pendingAmount > 0 ? (
                            <span className="text-xs font-bold bg-red-100 text-red-700 px-2 py-1 rounded">Due Now</span>
                        ) : (
                            <span className="text-xs font-bold bg-green-100 text-green-700 px-2 py-1 rounded">Clear</span>
                        )}
                    </div>
                    <h4 className="text-2xl font-bold text-slate-900">₹{pendingAmount.toLocaleString()}</h4>
                    <p className="text-sm text-slate-500">Pending Dues</p>
                </div>
            </div>

            {/* Semester Exam Timetable - Real Data from Supabase */}
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="p-6 border-b border-slate-200 flex justify-between items-center bg-slate-50">
                    <h3 className="font-bold text-lg text-slate-800 flex items-center gap-2">
                        <FileClock className="text-orange-500" size={20} /> Semester Exam Timetable
                    </h3>
                    <span className="text-xs bg-orange-100 text-orange-700 px-3 py-1 rounded-full font-bold">
                        {semExams.length} Exams Scheduled
                    </span>
                </div>
                <div className="p-0 overflow-x-auto">
                    {loadingExams ? (
                        <div className="p-8 text-center text-slate-400 flex items-center justify-center gap-2">
                            <Loader2 className="animate-spin" size={20} /> Loading exam schedule...
                        </div>
                    ) : semExams.length === 0 ? (
                        <div className="p-8 text-center text-slate-400">
                            <FileClock size={40} className="mx-auto mb-2 opacity-30" />
                            <p>No semester exams scheduled yet.</p>
                            <p className="text-sm">Check back later for updates from staff.</p>
                        </div>
                    ) : (
                        <table className="w-full text-left min-w-[600px]">
                            <thead className="bg-slate-50 text-slate-500 text-xs uppercase border-b border-slate-100">
                                <tr>
                                    <th className="p-4 pl-6">Subject Name</th>
                                    <th className="p-4">Date</th>
                                    <th className="p-4">Time</th>
                                    <th className="p-4">Venue</th>
                                    <th className="p-4 text-right pr-6">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-sm">
                                {semExams.map((exam, i) => {
                                    const status = getExamStatus(exam.exam_date);
                                    return (
                                        <tr key={i} className="hover:bg-slate-50 transition-colors">
                                            <td className="p-4 pl-6 font-semibold text-slate-700">{exam.subject}</td>
                                            <td className="p-4 text-slate-600">
                                                {exam.exam_date ? new Date(exam.exam_date).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' }) : '-'}
                                            </td>
                                            <td className="p-4 text-slate-600">{exam.exam_time || '-'}</td>
                                            <td className="p-4 text-slate-600">{exam.venue || 'TBA'}</td>
                                            <td className="p-4 text-right pr-6">
                                                <span className={`px-2 py-1 rounded text-xs font-bold ${status.color}`}>
                                                    {status.label}
                                                </span>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </div>
            </div>
        </div>
    );
};

const DashboardOverview = ({ user, invoices, students, leads }: { user: User, invoices: FeeInvoice[], students: User[], leads: Lead[] }) => {
    if (user.role === UserRole.ADMIN) {
        return <AdminDashboardOverview />
    } else if (user.role === UserRole.STAFF) {
        return <StaffDashboardOverview user={user} />
    }
    return <StudentDashboard user={user} invoices={invoices} />
}
