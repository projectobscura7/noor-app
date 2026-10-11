'use client';

import dynamic from 'next/dynamic';

const SwaggerUIWrapper = dynamic(
  () => import('@/components/api-docs/SwaggerUIWrapper').then(mod => mod.default),
  { ssr: false, loading: () => <div className="flex items-center justify-center h-[60vh]"><div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" /></div> }
);

export default function SwaggerUIDynamicWrapper() {
  return <SwaggerUIWrapper />;
}