import { Code2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.js';

export function Brand({ onClick, to }: { onClick?: () => void; to?: string }) {
  const { user } = useAuth();
  const target = to ?? (user ? '/dashboard' : '/');
  return (
    <Link to={target} className="brand" onClick={onClick}>
      <span className="brand-mark"><Code2 aria-hidden="true" /></span>
      <span>LeetRevise</span>
    </Link>
  );
}
