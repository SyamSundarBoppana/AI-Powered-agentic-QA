import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { buttonClass } from '@/components/Button'
import { EmptyState } from '@/components/States'

export default function NotFoundPage() {
  return (
    <div className="panel">
      <EmptyState icon={<Compass />} title="Nothing recorded at this address" action={<Link to="/projects" className={buttonClass('primary')}>Back to projects</Link>}>
        The page you asked for doesn't exist.
      </EmptyState>
    </div>
  )
}
