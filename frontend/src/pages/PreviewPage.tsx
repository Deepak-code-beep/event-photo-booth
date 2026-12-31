import { BoothButton } from '../components/BoothButton';
import { ScreenShell } from '../components/ScreenShell';

interface PreviewPageProps {
  image: string;
  photoId: string | null;
  accent: string;
  onChangeFrame: () => void;
  onContinue: () => void;
}

export function PreviewPage({ image, photoId, accent, onChangeFrame, onContinue }: PreviewPageProps) {
  return (
    <ScreenShell
      eyebrow="Step 3 of 6"
      heading="Your final photo"
      subheading={photoId ? `Saved on the booth as ${photoId}` : undefined}
      accent={accent}
      wide
    >
      <div className="preview">
        <img className="preview__image" src={image} alt="Your final photo with the chosen frame" />
      </div>

      <div className="button-row">
        <BoothButton variant="ghost" onClick={onChangeFrame}>
          Change frame
        </BoothButton>
        <BoothButton size="xl" onClick={onContinue}>
          Continue
        </BoothButton>
      </div>
    </ScreenShell>
  );
}
