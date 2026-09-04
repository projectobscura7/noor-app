import { NextResponse } from 'next/server';

const DHIKR_TYPES = [
  { type: 'subhanallah', label: 'Subhanallah', phrase: 'سبحان الله', target: 33, reward: 'Forgiveness of sins' },
  { type: 'alhamdulillah', label: 'Alhamdulillah', phrase: 'الحمد لله', target: 33, reward: 'Fills the scales with good deeds' },
  { type: 'allahuakbar', label: 'Allahu Akbar', phrase: 'الله أكبر', target: 34, reward: 'Protection from Hellfire' },
  { type: 'la-ilaha-illallah', label: 'La ilaha illallah', phrase: 'لا إله إلا الله', target: 100, reward: 'Best form of remembrance' },
  { type: 'astaghfirullah', label: 'Astaghfirullah', phrase: 'أستغفر الله', target: 100, reward: 'Relief from distress' },
  { type: 'subhanallahi-wabihamdihi', label: 'Subhanallahi wa bihamdihi', phrase: 'سبحان الله وبحمده', target: 100, reward: 'Erases sins like foam on the sea' },
];

export async function GET() {
  return NextResponse.json({ types: DHIKR_TYPES });
}