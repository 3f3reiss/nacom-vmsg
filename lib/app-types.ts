export type Language = 'tr' | 'en'

export type ThemeMode = 'dark' | 'light'

export type NacomPassTier = 'plus' | 'premium' | 'ultimate'

export type NacomPassStatus = 'inactive' | 'active' | 'revoked'

export type NacomPassFontStyle = 'default' | 'modern' | 'editorial' | 'mono'

export type NacomPassProfileBackgroundStyle =
  | 'default'
  | 'azure'
  | 'emerald'
  | 'rose'
  | 'sunset'
  | 'midnight'
  | 'rainbow'

export type NacomPassAppSurfaceEffect = 'default' | 'ultimate'

export type Profile = {
  id: string
  username: string
  display_name: string | null
  bio: string | null
  avatar_path: string | null
  language: Language
  theme?: ThemeMode | 'system' | null
  last_seen_at: string | null
}

export type Conversation = {
  id: string
  kind: 'direct' | 'group' | 'system'
  created_by: string | null
  direct_key: string | null
  title: string | null
  archived_at?: string | null
  last_message_at: string | null
  created_at: string
  updated_at: string
}

export type ConversationParticipant = {
  conversation_id: string
  user_id: string
  role: 'owner' | 'admin' | 'member'
  joined_at: string
  last_read_at: string | null
  cleared_at: string | null
  archived_at: string | null
  left_at: string | null
}

export type ConversationPreference = {
  conversation_id: string
  user_id: string
  is_favorite: boolean
  is_locked: boolean
  created_at: string
  updated_at: string
}

export type LockedChatPasswordState = {
  has_password: boolean
}

export type ConversationMessage = {
  id: string
  conversation_id: string
  sender_id: string | null
  message_type: 'text' | 'system'
  content: string
  created_at: string
  deleted_at: string | null
  client_id?: string
  client_created_at?: string
  delivery_state?: 'pending' | 'failed'
}

export type ChatRequest = {
  id: string
  requester_id: string
  target_id: string
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled'
  created_at: string
  updated_at: string
  responded_at: string | null
  conversation_id: string | null
}

export type PrivateProfileSearchResult = {
  profile: Profile
  request: ChatRequest | null
  conversation: Conversation | null
}

export type ChatRequestListItem = {
  request: ChatRequest
  profile: Profile
  direction: 'incoming' | 'outgoing'
}

export type SidebarItem = {
  profile: Profile
  conversation: Conversation | null
  lastMessage: ConversationMessage | null
}

export type NacomPassMembership = {
  user_id: string
  tier: NacomPassTier | null
  status: NacomPassStatus
  source: 'code' | 'owner' | 'manual'
  source_code_id: string | null
  activated_at: string | null
  activated_by: string | null
  revoked_at: string | null
  revoked_by: string | null
  revoke_reason: string | null
  updated_at: string
}

export type NacomPassPreferences = {
  user_id: string
  font_style: NacomPassFontStyle
  profile_background_style: NacomPassProfileBackgroundStyle
  app_surface_effect: NacomPassAppSurfaceEffect
}
