import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { currentUser } from '@/lib/data'
import { Frame } from './Frame'
import { Heading, money } from './UI'
import { perform } from '@/app/actions'

export async function JobDetail({ id, error }: { id: string, error?: string }) {
  const { db, user } = await currentUser()
  if (!user) redirect('/auth')
  const { data: job } = await db.from('jobs').select('*').eq('id',id).maybeSingle()
  if (!job) notFound()
  const { data: review } = await db.from('reviews').select('id,rating,comment,reply').eq('job_id',id).maybeSingle()
  const hidden = (action: string, target = id) => <>
    <input type="hidden" name="action" value={action}/><input type="hidden" name="id" value={target}/>
    <input type="hidden" name="job" value={id}/><input type="hidden" name="returnTo" value={'/jobs/'+id}/>
  </>
  return <Frame><div className="crumb"><Link href="/orders">Orders</Link> › Booking</div>
    <Heading title={'Booking #'+id.slice(0,8)}/>{error && <p role="alert" className="notice">{error}</p>}
    <div className="card form"><p>Status · {job.status}</p><p>Quantity · {job.qty}</p><b className="price">{money(job.price_mwk)}</b>
      {job.driver_id === user.id && job.status === 'accepted' && <form action={perform}>{hidden('startJob')}<button className="primary">Start trip</button></form>}
      {job.customer_id === user.id && ['accepted','in_progress'].includes(job.status) && <form action={perform}>{hidden('completeJob')}<button className="primary">Confirm completion</button></form>}
    </div>
    {job.status === 'completed' && job.customer_id === user.id && !review && <section><h2>Review your trip</h2>
      <form action={perform} className="card form">{hidden('reviewJob')}
        <label>Rating<select name="rating" defaultValue="5">{[5,4,3,2,1].map(n => <option key={n}>{n}</option>)}</select></label>
        <label>Comment<textarea name="comment"/></label><button className="primary">Submit review</button></form></section>}
    {review && <section><h2>Review</h2><div className="card form"><p>★ {review.rating} · {review.comment}</p>
      {review.reply && <p>Reply · {review.reply}</p>}
      {job.driver_id === user.id && !review.reply && <form action={perform} className="form">{hidden('replyReview',review.id)}
        <label>Reply<textarea name="reply" required/></label><button className="secondary">Send reply</button></form>}
    </div></section>}
  </Frame>
}
