import cinema from '../../assets/product/cinema.svg';
import music from '../../assets/product/music.svg';
import cloud from '../../assets/product/cloud.svg';
import generic from '../../assets/home/subscriptions.svg';

const icons: Record<string, string> = { 'demo-cinema': cinema, 'demo-music': music, 'demo-cloud': cloud };

export function ServiceIcon({ service }: { service: string | null }) {
  return <span className="service-icon"><img src={icons[service ?? ''] ?? generic} alt="" /></span>;
}
