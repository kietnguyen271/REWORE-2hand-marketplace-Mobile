import { apiRequest } from './rewore';

export type StoryItem = {
  id: string;
  authorId: string;
  storyType: 'PHOTO' | 'TEXT' | 'DROP_PROMO' | 'AUCTION_PROMO';
  caption: string | null;
  sublabel: string | null;
  mediaUrl: string | null;
  backgroundStyle: string | null;
  productId: string | null;
  auctionId: string | null;
  ctaText: string | null;
  expiresAt: string;
  createdAt: string;
  product?: { id: string; title: string; price: number; images: string[] } | null;
  auction?: { id: string; status: string; currentBid: number } | null;
  viewedByMe: boolean;
};

export type StoryGroup = {
  authorId: string;
  author: { id: string; name: string; avatar: string | null; shopName?: string | null };
  isOwnGroup: boolean;
  hasUnviewed: boolean;
  hasLiveAuction: boolean;
  hasDropPromo: boolean;
  stories: StoryItem[];
};

export const storiesApi = {
  feed: () => apiRequest<{ success: true; data: StoryGroup[] }>('/api/stories', { auth: true }),
  view: (id: string) => apiRequest<{ success: true }>(`/api/stories/${id}/view`, { method: 'POST', auth: true }),
};
