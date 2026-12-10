import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sign out",
};

export default function LogoutLayout({ children }: { children: React.ReactNode }) {
  return children;
}
