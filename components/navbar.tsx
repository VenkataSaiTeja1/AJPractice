'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { getCurrentSession, logoutUser } from '@/lib/supabase';
import { LogOut, BookOpen, User, ShieldAlert, GraduationCap } from 'lucide-react';
import { getBranchFromRoll } from '@/lib/task-assignment';
import ThemeToggle from '@/components/theme-toggle';

export default function Navbar() {
  const router = useRouter();
  const pathname = usePathname();
  const [profile, setProfile] = useState<any>(null);

  useEffect(() => {
    // Read session on mount
    setProfile(getCurrentSession());

    // Sync state periodically (every 1.5 seconds) in case of updates
    const interval = setInterval(() => {
      setProfile(getCurrentSession());
    }, 1500);

    return () => clearInterval(interval);
  }, [pathname]);

  const handleLogout = () => {
    logoutUser();
    setProfile(null);
    router.push('/login');
  };

  // Do not show navbar on login page
  if (pathname === '/' || pathname === '/login') return null;

  // Format student branch and year for display
  const getCohortLabel = () => {
    if (!profile) return '';
    if (profile.role === 'faculty') return 'Faculty';
    const roll = profile.roll_number?.toUpperCase() || '';
    if (profile.year === 1 || roll.startsWith('26FE')) {
      const branch = getBranchFromRoll(roll) || profile.section || 'C & DS';
      return `1st Year (${branch}) · Roll: ${profile.roll_number || 'N/A'}`;
    }
    if (profile.year === 2) {
      return `2nd Year (${profile.section || 'A'}) · Roll: ${profile.roll_number || 'N/A'}`;
    }
    return `3rd Year · Roll: ${profile.roll_number || 'N/A'}`;
  };

  return (
    <nav className={`${pathname?.startsWith('/practice') ? 'lg:sticky' : 'sticky'} top-0 z-50 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl backdrop-saturate-150 transition-colors duration-200`}>
      <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-2">
          
          {/* Logo / Branding */}
          <Link
            href="/dashboard"
            className="group flex items-center gap-2.5 transition-opacity hover:opacity-85 shrink-0"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary shadow-md">
              <GraduationCap className="h-5 w-5 text-on-primary" />
            </div>
            <span className="text-base sm:text-lg font-bold tracking-tight text-slate-900">
              Practice Portal <span className="hidden font-medium text-slate-500 sm:inline">by VVS</span>
            </span>
          </Link>

          {/* Right‑side: nav links + theme toggle + profile */}
          <div className="flex items-center gap-2 sm:gap-3">
            {profile && (
              <>
                {/* Dashboard Link */}
                <Link
                  href="/dashboard"
                  className={`flex items-center gap-1.5 rounded-full px-3 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold transition-all duration-200 ${
                    pathname === '/dashboard'
                      ? 'bg-slate-100 text-slate-900 shadow-xs ring-1 ring-slate-300'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  <span className="hidden sm:inline">Dashboard</span>
                </Link>

                {/* Faculty Control Panel Link */}
                {profile.role === 'faculty' && (
                  <Link
                    href="/admin"
                    className={`flex items-center gap-1.5 rounded-full px-3 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold transition-all duration-200 ${
                      pathname === '/admin'
                        ? 'bg-rose-50 text-rose-600 shadow-xs ring-1 ring-rose-200'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <ShieldAlert className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    <span className="hidden md:inline">Faculty Control Panel</span>
                    <span className="md:hidden">Admin</span>
                  </Link>
                )}

                {/* Divider */}
                <div className="h-6 w-px bg-slate-200 hidden sm:block" />

                {/* Profile Badge & Logout */}
                <div className="flex items-center gap-2 sm:gap-3">
                  {/* Avatar */}
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-xs font-bold uppercase text-on-primary shadow-xs shrink-0">
                    {profile.full_name ? profile.full_name.charAt(0) : '?'}
                  </div>

                  {/* Name & Role */}
                  <div className="hidden lg:flex flex-col text-right">
                    <span className="text-xs font-bold leading-tight text-slate-900 max-w-[130px] truncate">
                      {profile.full_name}
                    </span>
                    <span className="text-[10px] leading-tight text-slate-500">
                      {getCohortLabel()}
                    </span>
                  </div>

                  {/* Logout Button */}
                  <button
                    onClick={handleLogout}
                    className="flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 sm:px-3 py-1.5 text-xs font-medium text-slate-600 shadow-xs transition-all duration-200 hover:border-red-200 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    title="Sign Out"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Logout</span>
                  </button>
                </div>
              </>
            )}

            {/* Dark / Light Mode Switcher */}
            <ThemeToggle />

            {/* Not logged in – Sign In CTA */}
            {!profile && (
              <Link
                href="/login"
                className="flex items-center gap-1.5 rounded-full bg-primary hover:bg-primary-hover px-4 sm:px-5 py-2 text-xs sm:text-sm font-semibold text-on-primary shadow-md transition-all duration-200"
              >
                <User className="h-4 w-4" />
                Sign In
              </Link>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}
