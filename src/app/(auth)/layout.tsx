import { ReactNode } from 'react';
import GalaxyBackgroundClient from './GalaxyBackgroundClient';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[#030208] text-white relative overflow-hidden">
      <GalaxyBackgroundClient />
      <main className="relative z-10 min-h-screen flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">
          {children}
        </div>
      </main>
    </div>
  );
}