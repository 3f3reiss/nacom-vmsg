import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://qzsetopnfcsbkuyaklru.supabase.co'
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InF6c2V0b3BuZmNzYmt1eWFrbHJ1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM1MjE0MzYsImV4cCI6MjA4OTA5NzQzNn0.qmVg5rG3tcWcqt0dtK9yhkw1ByMkuFab1PrUObuwZZ8'

export const supabase = createClient(supabaseUrl, supabaseKey)
