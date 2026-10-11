import { createFileRoute } from '@tanstack/react-router';
import { ModulePage } from '@/components/management/module-page';
import { pageHead } from '@/components/management/navigation';
export const Route = createFileRoute('/_authenticated/ingredientes')({ head: () => pageHead('Ingredientes e fornecedores', 'Organização dos ingredientes e fornecedores da Doce da Tina.'), component: Page });
function Page() {return <ModulePage section="/ingredientes"/>;}
