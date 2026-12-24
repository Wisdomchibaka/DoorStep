import Link from 'next/link'
import { perform } from '@/app/actions'

type Review = {
  id: string
  rating: number
  comment: string | null
  created_at: string
}

export function ShopEngagement({ shopId, averageRating, reviewCount, reviews, ownReview, isOwner, authenticated, isFollowing, canReview }: {
  shopId: string
  averageRating: number | null
  reviewCount: number
  reviews: Review[]
  ownReview: { rating: number; comment: string } | null
  isOwner: boolean
  authenticated: boolean
  isFollowing: boolean
  canReview: boolean
}) {
  return <section className="shop-community card" aria-label="Shop reviews and following">
    <div className="shop-community-strip">
      <div className="shop-community-summary">
        <strong>Shop reviews</strong>
        <span className={reviewCount ? 'shop-community-rating' : 'muted'}>{reviewCount
          ? `★ ${averageRating?.toFixed(1)} · ${reviewCount} verified ${reviewCount === 1 ? 'review' : 'reviews'}`
          : 'Customers can review after receiving an order.'}</span>
      </div>
      <div className="shop-community-actions">
        <details className="shop-review-details">
          <summary>{canReview && authenticated ? (ownReview ? 'Edit review' : 'Write a review')
            : reviewCount ? 'Read reviews' : 'Reviews'}</summary>
          <div className="shop-community-body">
            <div className="shop-review-list">
              <h3>Customer reviews</h3>
              {reviews.length ? reviews.map(review => <article className="shop-review" key={review.id}>
                <strong aria-label={`${review.rating} out of 5 stars`}>{'★'.repeat(review.rating)}{'☆'.repeat(5-review.rating)}</strong>
                {review.comment && <p>{review.comment}</p>}
              </article>) : <p className="muted">No customer reviews yet.</p>}
            </div>
            {!isOwner && (authenticated
              ? canReview
                ? <form action={perform} className="shop-review-form">
                    <input type="hidden" name="action" value="shopReview"/>
                    <input type="hidden" name="id" value={shopId}/>
                    <label>Rating
                      <select name="rating" defaultValue={String(ownReview?.rating || 5)}>
                        {[5,4,3,2,1].map(rating => <option value={rating} key={rating}>{rating} stars</option>)}
                      </select>
                    </label>
                    <label>Your review
                      <textarea name="comment" maxLength={1000} rows={3} defaultValue={ownReview?.comment || ''} placeholder="Share your experience with this shop."/>
                    </label>
                    <button className="primary">{ownReview ? 'Update review' : 'Submit review'}</button>
                  </form>
                : <p className="muted shop-review-note">You can review this shop after your order is marked received.</p>
              : <p className="muted shop-review-note"><Link href="/auth">Sign in</Link> to follow this shop and review it after an order.</p>)}
          </div>
        </details>
        {!isOwner && (authenticated
          ? <form action={perform}>
              <input type="hidden" name="action" value={isFollowing ? 'unfollow' : 'follow'}/>
              <input type="hidden" name="id" value={shopId}/>
              <input type="hidden" name="returnTo" value={'/shops/'+shopId}/>
              <button className={isFollowing ? 'secondary' : 'primary'}>{isFollowing ? 'Unfollow shop' : 'Follow shop'}</button>
            </form>
          : <Link className="secondary" href="/auth">Sign in to follow</Link>)}
      </div>
    </div>
  </section>
}
