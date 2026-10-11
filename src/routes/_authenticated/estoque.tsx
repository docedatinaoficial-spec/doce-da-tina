import { createFileRoute } from '@tanstack/react-router';
import { ModulePage } from '@/components/management/module-page';
import { pageHead } from '@/components/management/navigation';
export const Route = createFileRoute('/_authenticated/estoque')({ head: () => pageHead('Estoque e lotes', 'Estoque, lotes e validades da sua confeitaria.'), component: Page });
function Page() {return <ModulePage section="/estoque"/>;}
