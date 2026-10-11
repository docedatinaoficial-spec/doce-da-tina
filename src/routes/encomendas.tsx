import { createFileRoute } from '@tanstack/react-router';
import { ModulePage } from '@/components/management/module-page';
import { pageHead } from '@/components/management/navigation';
export const Route = createFileRoute('/encomendas')({ head: () => pageHead('Encomendas', 'Organização de encomendas e entregas da Doce da Tina.'), component: Page });
function Page() {return <ModulePage section="/encomendas"/>;}
