import {AdminShell} from '@/components/admin/admin-shell';
import './admin.css';
import {LiveAdmin} from '@/components/admin/live-admin';
import {productionEnvelopeRequired} from '@/lib/deployment/policy';
export default function AdminLayout({children}:{children:React.ReactNode}){return process.env.EARVINS_LOCAL_ORDERING==='1'||productionEnvelopeRequired(process.env)?<LiveAdmin/>:<AdminShell>{children}</AdminShell>}
