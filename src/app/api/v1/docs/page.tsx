import SwaggerUIDynamicWrapper from '@/components/api-docs/SwaggerUIDynamicWrapper';
import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'API Documentation - Noor',
  description: 'Interactive API documentation for Noor Islamic Companion API v1',
};

export const dynamic = 'force-dynamic';

export default function ApiDocsPage() {
  return <SwaggerUIDynamicWrapper />;
}