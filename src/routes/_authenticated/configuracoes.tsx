import { createFileRoute } from '@tanstack/react-router';
import { ModulePage } from '@/components/management/module-page';
import { pageHead } from '@/components/management/navigation';
export const Route = createFileRoute('/_authenticated/configuracoes')({ head: () => pageHead('Configurações', 'Dados da confeitaria e configurações de acesso.'), component: Page });
function Page() {return <ModulePage section="/configuracoes"/>;}
