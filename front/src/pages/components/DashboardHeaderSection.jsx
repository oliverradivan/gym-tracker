const todayFormatter = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})

export default function DashboardHeaderSection({ username }) {
  const now = new Date()
  const hour = now.getHours()
  const greeting =
    hour >= 5 && hour < 12
      ? 'Good  morning'
      : hour >= 12 && hour < 17
        ? 'Good  afternoon'
        : hour >= 17 && hour < 21
          ? 'Good  evening'
          : 'Good  night'
  const displayUsername = username
    ? username.charAt(0).toUpperCase() + username.slice(1)
    : username

  return (
    <header className="dash-header">
      <h1 className="dash-greeting">
        {greeting } <span className="dash-username"> { displayUsername}. </span>
      </h1>
      <div className="dash-header-footer">
        <img
          className="dash-mascot"
          src="/logo_video.webp"
          alt="Hamster lifting weights"
        />
        <p className="dash-date"> {todayFormatter.format(now)}</p>
      </div>
    </header>
  )
}
