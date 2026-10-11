import { createFileRoute } from '@tanstack/react-router';
import { ModulePage } from '@/components/management/module-page';
import { pageHead } from '@/components/management/navigation';
export const Route = createFileRoute('/_authenticated/vendas')({ head: () => pageHead('Vendas', 'Acompanhamento das vendas da sua confeitaria.'), component: Page });
function Page() {return <ModulePage section="/vendas"/>;}
