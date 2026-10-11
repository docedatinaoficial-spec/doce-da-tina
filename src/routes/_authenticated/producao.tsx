import { createFileRoute } from '@tanstack/react-router';
import { ModulePage } from '@/components/management/module-page';
import { pageHead } from '@/components/management/navigation';
export const Route = createFileRoute('/_authenticated/producao')({ head: () => pageHead('Produção', 'Programação e acompanhamento da produção artesanal.'), component: Page });
function Page() {return <ModulePage section="/producao"/>;}
