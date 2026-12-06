export const dynamic = 'force-dynamic';

export default function NotFound() {
  return (
    <div className="min-h-screen safe-area-page safe-area-page-pad-4 bg-[#030208] text-white flex items-center justify-center">
      <div className="text-center max-w-md">
        <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-gradient-to-br from-emerald-500 to-emerald-700 mb-8">
          <svg className="w-10 h-10 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 2L9.19 8.63 2 9.24l5.46 4.73L5.82 21 12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2z" />
          </svg>
        </div>
        <h1 className="text-4xl font-bold bg-gradient-to-r from-[#D4A574] to-[#F5DEB3] bg-clip-text text-transparent mb-4">
          404
        </h1>
        <p className="text-white/60 text-lg mb-8">
          Page not found. The path you&apos;re looking for doesn&apos;t exist.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <a
            href="/"
            className="bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-700 hover:to-emerald-800 px-6 py-3 rounded-xl font-medium inline-flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Back to Home
          </a>
          <a
            href="/en"
            className="border-[#D4A574]/30 text-[#D4A574] hover:text-[#F5DEB3] hover:border-[#D4A574]/60 px-6 py-3 rounded-xl font-medium inline-flex items-center gap-2"
          >
            Open App
          </a>
        </div>
      </div>
    </div>
  );
}