export const useToast = () => ({
  toast: (options: any) => console.log(options)
})

export const toast = (options: any) => console.log(options)
// A lightweight fallback since we use sonner normally but let's implement a real one or use Sonner.
// Wait, package.json has sonner. Let's just use sonner!
