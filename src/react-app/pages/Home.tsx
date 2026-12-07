import { Icon } from '@/react-app/components/ui/Icon';

export default function Home() {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-background">
      <div className="animate-spin">
        <Icon name="progress_activity" className="w-10 h-10 text-primary" />
      </div>
    </div>
  );
}
