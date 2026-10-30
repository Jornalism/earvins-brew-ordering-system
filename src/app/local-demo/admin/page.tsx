import {notFound} from 'next/navigation';
import {LocalDemoDashboard} from '@/components/local-demo-dashboard';
import '../../admin/admin.css';
export default function DemoDashboard(){if(process.env.NODE_ENV!=='development'||process.env.EARVINS_LAN_DEMO!=='1')notFound();return <LocalDemoDashboard/>;}
