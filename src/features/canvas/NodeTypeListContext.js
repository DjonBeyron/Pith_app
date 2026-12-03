import { createContext, useContext } from 'react'
import { NODE_TYPES } from './nodeTypes.js'

// Какие типы нод предлагает холст: по умолчанию — типы обычного урока. Холст вкладки «Финал» подменяет список (FINAL_NODE_TYPES: сообщения чата + ноды сцены),
// поэтому ноды сцены есть только там, а меню типа и выбор типа у ноды — те же компоненты, что в уроке.
export const NodeTypeListContext = createContext(NODE_TYPES)
export const useNodeTypeList = () => useContext(NodeTypeListContext)
