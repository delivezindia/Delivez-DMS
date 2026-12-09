const V = {
  default: 'border-line bg-white text-ink hover:border-ink',
  primary: 'border-transparent bg-ink text-white',
  yellow: 'border-ink bg-brand text-ink',
  red: 'border-transparent bg-accent text-white',
}

export default function Button({ variant = 'default', small, className = '', ...rest }) {
  return (
    <button
      className={`inline-flex items-center justify-center whitespace-nowrap rounded-lg border-[1.5px] font-semibold disabled:cursor-not-allowed disabled:opacity-45 ${
        small ? 'min-h-[34px] px-2.5 text-sm' : 'min-h-10 px-3.5 text-[15px]'
      } ${V[variant]} ${className}`}
      {...rest}
    />
  )
}

export const LinkBtn = ({ className = '', ...rest }) => <button className={`font-semibold text-info hover:underline ${className}`} {...rest} />
