export type Role = "ADMIN" | "SCHOOL_ADMIN" | "TEACHER" | "STUDENT";

export type NavItem = {
  label: string;
  href: string;
  roles: Role[];
  description?: string;
};

export const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", roles: ["ADMIN", "SCHOOL_ADMIN", "TEACHER", "STUDENT"], description: "Overview" },
  { label: "Schools", href: "/schools", roles: ["ADMIN", "SCHOOL_ADMIN"], description: "Manage schools" },
  { label: "School Admins", href: "/school-admins", roles: ["ADMIN", "SCHOOL_ADMIN"], description: "School administrator accounts" },
  { label: "Teachers", href: "/teachers", roles: ["ADMIN", "SCHOOL_ADMIN"], description: "Teacher accounts" },
  { label: "Students", href: "/students", roles: ["ADMIN", "SCHOOL_ADMIN", "TEACHER"], description: "Student records" },
  { label: "Classes", href: "/classes", roles: ["ADMIN", "SCHOOL_ADMIN"], description: "Class management" },
  { label: "Academic Years", href: "/academic-years", roles: ["ADMIN", "SCHOOL_ADMIN"], description: "Years and terms" },
  { label: "Attendance", href: "/attendance", roles: ["ADMIN", "SCHOOL_ADMIN", "TEACHER", "STUDENT"], description: "Attendance records" },
  { label: "Fees", href: "/fees", roles: ["ADMIN", "SCHOOL_ADMIN", "TEACHER", "STUDENT"], description: "Fees and payments" },
  { label: "Homework", href: "/homework", roles: ["ADMIN", "SCHOOL_ADMIN", "TEACHER", "STUDENT"], description: "Homework and assignments" },
  { label: "Notifications", href: "/notifications", roles: ["ADMIN", "SCHOOL_ADMIN", "TEACHER", "STUDENT"], description: "Messages and updates" },
  { label: "Profile", href: "/profile", roles: ["ADMIN", "SCHOOL_ADMIN", "TEACHER", "STUDENT"], description: "Your account" },
];

export function navItemsForRole(role?: string) {
  return NAV_ITEMS.filter((item) => role && (item.roles as string[]).includes(role));
}

export function roleLabel(role?: string) {
  switch (role) {
    case "ADMIN": return "Admin";
    case "SCHOOL_ADMIN": return "School Admin";
    case "TEACHER": return "Teacher";
    case "STUDENT": return "Student";
    default: return role || "User";
  }
}
