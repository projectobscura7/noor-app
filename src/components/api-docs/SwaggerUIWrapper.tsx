'use client';

import { useEffect, useState } from 'react';

export default function SwaggerUIWrapper() {
  const [SwaggerUI, setSwaggerUI] = useState<any>(null);

  useEffect(() => {
    import('swagger-ui-react').then(mod => setSwaggerUI(mod.default));
    // Load Swagger UI CSS
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'https://unpkg.com/swagger-ui-dist@5.11.0/swagger-ui.css';
    document.head.appendChild(link);
    return () => {
      document.head.removeChild(link);
    };
  }, []);

  if (!SwaggerUI) {
    return <div className="flex items-center justify-center h-[60vh]"><div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" /></div>;
  }

  return (
    <div className="min-h-screen bg-[#030208] text-white">
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold bg-gradient-to-r from-[#D4A574] to-[#F5DEB3] bg-clip-text text-transparent">
            Noor API Documentation
          </h1>
          <p className="text-white/50 mt-2">API v1.0.0 - Interactive documentation with Swagger UI</p>
        </div>

        <div className="bg-white/5 border border-white/10 rounded-xl p-6">
          <SwaggerUI
            specUrl="/api/v1/openapi.json"
            dom_id="#swagger-ui"
            layout="BaseLayout"
            deepLinking={true}
            displayOperationId={false}
            defaultModelsExpandDepth={2}
            defaultModelExpandDepth={2}
            defaultModelRendering="example"
            displayRequestDuration={true}
            filter={true}
            showExtensions={true}
            showCommonExtensions={true}
            tryItOutEnabled={true}
            requestInterceptor={(req) => {
              // Add auth token if available
              const token = localStorage.getItem('noor-admin-token');
              if (token) {
                req.headers.Authorization = `Bearer ${token}`;
              }
              return req;
            }}
            presets={[
              'apis',
              'standalone',
            ]}
          />
        </div>
      </div>
    </div>
  );
}