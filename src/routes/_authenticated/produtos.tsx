import { createFileRoute } from '@tanstack/react-router';
import { ModulePage } from '@/components/management/module-page';
import { pageHead } from '@/components/management/navigation';
export const Route = createFileRoute('/_authenticated/produtos')({ head: () => pageHead('Produtos e receitas', 'Os produtos e receitas da sua confeitaria artesanal.'), component: Page });
function Page() {return <ModulePage section="/produtos"/>;}
